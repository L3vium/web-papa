/**
 * Forum — toutes les écritures passent par ces callables (les règles Firestore interdisent l'écriture client).
 * Contrat : shared/src/api.ts (schemas.forum* / FnOutputs). Modèle : shared/src/models.ts.
 *
 * Choix de cohérence des compteurs :
 *  • thread.postCount / profile.postCount comptent les messages publiés, y compris ceux supprimés ensuite
 *    (ils restent affichés comme « Message supprimé ») : jamais décrémentés.
 *  • category.threadCount compte les documents de fils existants (masqués inclus) : décrémenté
 *    uniquement par la suppression définitive d'un fil (forumModerate/deleteThread).
 */
import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { LIMITS } from "@shared/constants";
import type { ForumCategory, ForumPost, ForumThread, PublicProfile } from "@shared/models";
import { paths } from "@shared/models";
import { adminAuth, db, FieldValue } from "./lib/admin";
import { audit } from "./lib/audit";
import { callable, HttpsError, type AuthedContext } from "./lib/callable";
import { rateLimit } from "./lib/rateLimit";
import {
  canReadForum,
  canWriteForum,
  exceedsNewAccountLinks,
  countLinks,
  normalizeBody,
  normalizeTags,
  normalizeTitle,
  parseForumAccess,
  threadKeywords,
  truncate,
  writeDeniedMessage,
} from "./lib/forumUtils";

/* ───────────── Helpers ───────────── */

const NOTIFY_CAP = 500;
const BATCH_SIZE = 450;

const threadRef = (threadId: string) => db.doc(paths.thread(threadId));
const postRef = (threadId: string, postId: string) => db.doc(paths.post(threadId, postId));
const subscriberRef = (threadId: string, uid: string) => db.doc(`${paths.thread(threadId)}/subscribers/${uid}`);
const voteRef = (threadId: string, postId: string, uid: string) => db.doc(`${paths.post(threadId, postId)}/votes/${uid}`);

const isStaff = (ctx: AuthedContext) => ctx.isModerator; // isModerator inclut les admins (MFA)

async function forumAccess() {
  const snap = await db.doc(paths.siteConfig()).get();
  return parseForumAccess(snap.data()?.forumAccess);
}

const actor = (ctx: AuthedContext) => ({ isStaff: isStaff(ctx), isMember: ctx.isMember, emailVerified: ctx.emailVerified });

async function assertCanWrite(ctx: AuthedContext) {
  if (isStaff(ctx)) return;
  const access = await forumAccess();
  if (!canWriteForum(access, actor(ctx))) throw new HttpsError("permission-denied", writeDeniedMessage(access));
}

async function assertCanRead(ctx: AuthedContext) {
  if (isStaff(ctx)) return;
  const access = await forumAccess();
  if (!canReadForum(access, actor(ctx))) throw new HttpsError("permission-denied", "Accès au forum refusé.");
}

/** Cooldown + quota horaire partagés entre fils et réponses. */
async function postRateLimit(uid: string) {
  await rateLimit(`forumPost_${uid}`, { max: LIMITS.postsPerHour, windowSec: 3600, cooldownSec: LIMITS.postCooldownSec });
}

async function lightRateLimit(key: string, max: number) {
  await rateLimit(key, { max, windowSec: 3600 });
}

/** Anti-spam : un compte de moins de LIMITS.newAccountDays jours ne peut pas publier de liens (au-delà du quota). */
async function assertLinkPolicy(ctx: AuthedContext, body: string) {
  if (isStaff(ctx) || countLinks(body) <= LIMITS.newAccountMaxLinks) return;
  const user = await adminAuth.getUser(ctx.uid);
  const createdAt = Date.parse(user.metadata.creationTime);
  if (exceedsNewAccountLinks(body, createdAt)) {
    throw new HttpsError(
      "failed-precondition",
      LIMITS.newAccountMaxLinks === 0
        ? `Les comptes de moins de ${LIMITS.newAccountDays} jours ne peuvent pas encore publier de liens.`
        : `Les comptes de moins de ${LIMITS.newAccountDays} jours peuvent publier au plus ${LIMITS.newAccountMaxLinks} lien(s).`,
    );
  }
}

function cleanBody(raw: string) {
  const body = normalizeBody(raw);
  if (body.length < LIMITS.postBody.min) throw new HttpsError("invalid-argument", "Votre message est trop court.");
  if (body.length > LIMITS.postBody.max) throw new HttpsError("invalid-argument", "Votre message est trop long.");
  return body;
}

/** Nom public de l'auteur (profil forum), lu dans la transaction. */
async function readAuthor(tx: Transaction, ctx: AuthedContext) {
  const ref = db.doc(paths.profile(ctx.uid)) as DocumentReference<PublicProfile>;
  const snap = await tx.get(ref);
  const fromToken = typeof ctx.token.name === "string" ? ctx.token.name : "";
  const name = (snap.data()?.displayName || fromToken || "Membre").slice(0, LIMITS.displayName.max);
  return { ref, exists: snap.exists, name };
}

async function getThread(threadId: string) {
  const snap = await threadRef(threadId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Discussion introuvable.");
  return snap.data() as ForumThread;
}

/** Notifications in-app vers les abonnés (hors auteur), par lots. Les erreurs sont journalisées, jamais propagées. */
async function notifySubscribers(threadId: string, postId: string, title: string, authorId: string) {
  try {
    const subs = await db.collection(`${paths.thread(threadId)}/subscribers`).limit(NOTIFY_CAP + 1).get();
    const targets = subs.docs.map((d) => d.id).filter((uid) => uid !== authorId).slice(0, NOTIFY_CAP);
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = db.batch();
      for (const uid of targets.slice(i, i + BATCH_SIZE)) {
        batch.set(db.collection(paths.notifications(uid)).doc(), {
          kind: "forum_reply",
          title: `Nouvelle réponse : ${truncate(title)}`,
          link: `/forum/t/${threadId}#${postId}`,
          read: false,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    logger.error("[forum] échec de l'envoi des notifications", { threadId, postId, err });
  }
}

/* ───────────── Fils & messages ───────────── */

export const forumCreateThread = callable("forumCreateThread", {}, async (data, ctx) => {
  await assertCanWrite(ctx);
  const staff = isStaff(ctx);
  const title = normalizeTitle(data.title);
  if (title.length < LIMITS.threadTitle.min) throw new HttpsError("invalid-argument", "Le titre est trop court.");
  const body = cleanBody(data.body);
  const tags = normalizeTags(data.tags);

  const categoryRef = db.collection(paths.forumCategories()).doc(data.categoryId);
  const category = await categoryRef.get();
  if (!category.exists) throw new HttpsError("not-found", "Catégorie introuvable.");
  if ((category.data() as ForumCategory).staffOnly && !staff) {
    throw new HttpsError("permission-denied", "Seule l'équipe peut publier dans cette catégorie.");
  }

  await assertLinkPolicy(ctx, `${title}\n${body}`);
  await postRateLimit(ctx.uid);

  const tRef = db.collection(paths.threads()).doc();
  const pRef = tRef.collection("posts").doc();

  await db.runTransaction(async (tx) => {
    const cat = await tx.get(categoryRef);
    if (!cat.exists) throw new HttpsError("not-found", "Catégorie introuvable.");
    const author = await readAuthor(tx, ctx);
    const now = FieldValue.serverTimestamp();

    tx.set(tRef, {
      categoryId: data.categoryId,
      title,
      authorId: ctx.uid,
      authorName: author.name,
      createdAt: now,
      lastPostAt: now,
      lastPostAuthorName: author.name,
      postCount: 1,
      pinned: false,
      locked: false,
      hidden: false,
      tags,
      keywords: threadKeywords(title, tags),
      acceptedPostId: null,
      courseId: data.courseId ?? null,
    });
    tx.set(pRef, {
      authorId: ctx.uid,
      authorName: author.name,
      body,
      createdAt: now,
      editedAt: null,
      hidden: false,
      deleted: false,
      votes: 0,
      isFirst: true,
    });
    tx.update(categoryRef, { threadCount: FieldValue.increment(1) });
    if (author.exists) tx.update(author.ref, { postCount: FieldValue.increment(1) });
    tx.set(subscriberRef(tRef.id, ctx.uid), { createdAt: now });
  });

  return { threadId: tRef.id };
});

export const forumCreatePost = callable("forumCreatePost", {}, async (data, ctx) => {
  await assertCanWrite(ctx);
  const staff = isStaff(ctx);
  const body = cleanBody(data.body);

  const pre = await getThread(data.threadId);
  if (pre.hidden) throw new HttpsError("not-found", "Discussion introuvable.");
  if (pre.locked && !staff) throw new HttpsError("failed-precondition", "Cette discussion est verrouillée.");

  await assertLinkPolicy(ctx, body);
  await postRateLimit(ctx.uid);

  const tRef = threadRef(data.threadId);
  const pRef = tRef.collection("posts").doc();
  let title = pre.title;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(tRef);
    if (!snap.exists) throw new HttpsError("not-found", "Discussion introuvable.");
    const thread = snap.data() as ForumThread;
    if (thread.hidden) throw new HttpsError("not-found", "Discussion introuvable.");
    if (thread.locked && !staff) throw new HttpsError("failed-precondition", "Cette discussion est verrouillée.");
    title = thread.title;
    const author = await readAuthor(tx, ctx);
    const now = FieldValue.serverTimestamp();

    tx.set(pRef, {
      authorId: ctx.uid,
      authorName: author.name,
      body,
      createdAt: now,
      editedAt: null,
      hidden: false,
      deleted: false,
      votes: 0,
      isFirst: false,
    });
    tx.update(tRef, {
      postCount: FieldValue.increment(1),
      lastPostAt: now,
      lastPostAuthorName: author.name,
    });
    if (author.exists) tx.update(author.ref, { postCount: FieldValue.increment(1) });
    tx.set(subscriberRef(data.threadId, ctx.uid), { createdAt: now });
  });

  await notifySubscribers(data.threadId, pRef.id, title, ctx.uid);
  return { postId: pRef.id };
});

export const forumEditPost = callable("forumEditPost", {}, async (data, ctx) => {
  const staff = isStaff(ctx);
  await assertCanWrite(ctx);
  const body = cleanBody(data.body);
  await assertLinkPolicy(ctx, body);
  await lightRateLimit(`forumEdit_${ctx.uid}`, 60);

  const tRef = threadRef(data.threadId);
  const pRef = postRef(data.threadId, data.postId);
  let authorId = "";
  await db.runTransaction(async (tx) => {
    const [tSnap, pSnap] = await Promise.all([tx.get(tRef), tx.get(pRef)]);
    if (!tSnap.exists || !pSnap.exists) throw new HttpsError("not-found", "Message introuvable.");
    const thread = tSnap.data() as ForumThread;
    const post = pSnap.data() as ForumPost;
    authorId = post.authorId;
    if (post.deleted) throw new HttpsError("failed-precondition", "Ce message a été supprimé.");
    if (post.authorId !== ctx.uid && !staff) throw new HttpsError("permission-denied", "Vous ne pouvez modifier que vos propres messages.");
    if (!staff && (thread.hidden || post.hidden)) throw new HttpsError("not-found", "Message introuvable.");
    if (!staff && thread.locked) throw new HttpsError("failed-precondition", "Cette discussion est verrouillée.");
    tx.update(pRef, { body, editedAt: FieldValue.serverTimestamp() });
  });

  if (staff && authorId !== ctx.uid) {
    await audit(ctx.uid, "forum.editPost", pRef.path, { threadId: data.threadId, postId: data.postId, authorId });
  }
  return { ok: true };
});

export const forumDeletePost = callable("forumDeletePost", {}, async (data, ctx) => {
  const staff = isStaff(ctx);
  const tRef = threadRef(data.threadId);
  const pRef = postRef(data.threadId, data.postId);
  let authorId = "";

  await db.runTransaction(async (tx) => {
    const [tSnap, pSnap] = await Promise.all([tx.get(tRef), tx.get(pRef)]);
    if (!tSnap.exists || !pSnap.exists) throw new HttpsError("not-found", "Message introuvable.");
    const thread = tSnap.data() as ForumThread;
    const post = pSnap.data() as ForumPost;
    authorId = post.authorId;
    if (post.authorId !== ctx.uid && !staff) throw new HttpsError("permission-denied", "Vous ne pouvez supprimer que vos propres messages.");
    if (post.deleted) return; // idempotent

    tx.update(pRef, { deleted: true, body: "", editedAt: FieldValue.serverTimestamp() });
    const threadPatch: Record<string, unknown> = {};
    if (thread.acceptedPostId === data.postId) threadPatch.acceptedPostId = null;
    // Premier message d'un fil sans réponse : le fil n'a plus de contenu → masqué.
    if (post.isFirst && (thread.postCount ?? 1) <= 1) threadPatch.hidden = true;
    if (Object.keys(threadPatch).length) tx.update(tRef, threadPatch);
  });

  if (staff && authorId !== ctx.uid) {
    await audit(ctx.uid, "forum.deletePost", pRef.path, { threadId: data.threadId, postId: data.postId, authorId });
  }
  return { ok: true };
});

/* ───────────── Interactions ───────────── */

export const forumVote = callable("forumVote", {}, async (data, ctx) => {
  await assertCanWrite(ctx);
  await lightRateLimit(`forumVote_${ctx.uid}`, 200);

  const tRef = threadRef(data.threadId);
  const pRef = postRef(data.threadId, data.postId);
  const vRef = voteRef(data.threadId, data.postId, ctx.uid);

  const votes = await db.runTransaction(async (tx) => {
    const [tSnap, pSnap, vSnap] = await Promise.all([tx.get(tRef), tx.get(pRef), tx.get(vRef)]);
    if (!tSnap.exists || !pSnap.exists) throw new HttpsError("not-found", "Message introuvable.");
    const thread = tSnap.data() as ForumThread;
    const post = pSnap.data() as ForumPost;
    if (thread.hidden || post.hidden || post.deleted) throw new HttpsError("failed-precondition", "Ce message n'est plus disponible.");
    if (post.authorId === ctx.uid) throw new HttpsError("failed-precondition", "Vous ne pouvez pas voter pour votre propre message.");

    const current = post.votes ?? 0;
    if (data.value === 1 && !vSnap.exists) {
      tx.set(vRef, { value: 1, createdAt: FieldValue.serverTimestamp() });
      tx.update(pRef, { votes: FieldValue.increment(1) });
      return current + 1;
    }
    if (data.value === 0 && vSnap.exists) {
      tx.delete(vRef);
      tx.update(pRef, { votes: FieldValue.increment(-1) });
      return Math.max(0, current - 1);
    }
    return current; // déjà dans l'état demandé
  });

  return { votes };
});

export const forumAcceptAnswer = callable("forumAcceptAnswer", {}, async (data, ctx) => {
  const staff = isStaff(ctx);
  await assertCanWrite(ctx);
  const tRef = threadRef(data.threadId);
  let notify: { authorId: string; title: string } | null = null;

  await db.runTransaction(async (tx) => {
    const tSnap = await tx.get(tRef);
    if (!tSnap.exists) throw new HttpsError("not-found", "Discussion introuvable.");
    const thread = tSnap.data() as ForumThread;
    if (thread.authorId !== ctx.uid && !staff) {
      throw new HttpsError("permission-denied", "Seul l'auteur de la discussion peut choisir la réponse acceptée.");
    }
    if (!staff && thread.hidden) throw new HttpsError("not-found", "Discussion introuvable.");

    if (data.postId === null) {
      tx.update(tRef, { acceptedPostId: null });
      return;
    }
    const pSnap = await tx.get(postRef(data.threadId, data.postId));
    if (!pSnap.exists) throw new HttpsError("not-found", "Message introuvable.");
    const post = pSnap.data() as ForumPost;
    if (post.isFirst) throw new HttpsError("invalid-argument", "Le message d'ouverture ne peut pas être la réponse acceptée.");
    if (post.deleted || post.hidden) throw new HttpsError("failed-precondition", "Ce message n'est plus disponible.");
    if (thread.acceptedPostId === data.postId) return;
    tx.update(tRef, { acceptedPostId: data.postId });
    if (post.authorId !== ctx.uid) notify = { authorId: post.authorId, title: thread.title };
  });

  const n = notify as { authorId: string; title: string } | null;
  if (n && data.postId) {
    await db
      .collection(paths.notifications(n.authorId))
      .add({
        kind: "forum_accepted",
        title: `Votre réponse a été acceptée : ${truncate(n.title)}`,
        link: `/forum/t/${data.threadId}#${data.postId}`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      })
      .catch((err) => logger.error("[forum] notification forum_accepted", err));
  }
  return { ok: true };
});

export const forumReport = callable("forumReport", {}, async (data, ctx) => {
  await assertCanRead(ctx);
  const thread = await getThread(data.threadId);
  if (thread.hidden && !isStaff(ctx)) throw new HttpsError("not-found", "Discussion introuvable.");
  if (data.postId) {
    const post = await postRef(data.threadId, data.postId).get();
    if (!post.exists) throw new HttpsError("not-found", "Message introuvable.");
  }

  const postId = data.postId ?? null;
  const existing = await db
    .collection(paths.reports())
    .where("reporterId", "==", ctx.uid)
    .where("threadId", "==", data.threadId)
    .where("postId", "==", postId)
    .where("status", "==", "open")
    .limit(1)
    .get();
  if (!existing.empty) return { ok: true }; // déjà signalé, en attente de traitement

  await lightRateLimit(`forumReport_${ctx.uid}`, 10);
  await db.collection(paths.reports()).add({
    threadId: data.threadId,
    postId,
    reason: normalizeBody(data.reason).slice(0, LIMITS.reportReason),
    reporterId: ctx.uid,
    status: "open",
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});

export const forumSubscribe = callable("forumSubscribe", {}, async (data, ctx) => {
  await assertCanRead(ctx);
  const ref = subscriberRef(data.threadId, ctx.uid);
  if (!data.subscribe) {
    await ref.delete();
    return { subscribed: false };
  }
  const thread = await getThread(data.threadId);
  if (thread.hidden && !isStaff(ctx)) throw new HttpsError("not-found", "Discussion introuvable.");
  await ref.set({ createdAt: FieldValue.serverTimestamp() });
  return { subscribed: true };
});

/* ───────────── Modération ───────────── */

const THREAD_PATCH: Record<string, Partial<Pick<ForumThread, "pinned" | "locked" | "hidden">>> = {
  pin: { pinned: true },
  unpin: { pinned: false },
  lock: { locked: true },
  unlock: { locked: false },
  hide: { hidden: true },
  unhide: { hidden: false },
};

export const forumModerate = callable("forumModerate", { role: "moderator" }, async (data, ctx) => {
  const tRef = threadRef(data.threadId);
  const thread = await getThread(data.threadId);
  const details: Record<string, unknown> = { threadId: data.threadId, title: thread.title };

  switch (data.action) {
    case "hidePost":
    case "unhidePost": {
      if (!data.postId) throw new HttpsError("invalid-argument", "Message non précisé.");
      const pRef = postRef(data.threadId, data.postId);
      const post = await pRef.get();
      if (!post.exists) throw new HttpsError("not-found", "Message introuvable.");
      const hide = data.action === "hidePost";
      await db.runTransaction(async (tx) => {
        const t = (await tx.get(tRef)).data() as ForumThread | undefined;
        tx.update(pRef, { hidden: hide });
        if (hide && t?.acceptedPostId === data.postId) tx.update(tRef, { acceptedPostId: null });
      });
      details.postId = data.postId;
      details.authorId = post.data()?.authorId;
      break;
    }
    case "deleteThread": {
      await db.recursiveDelete(tRef);
      await db
        .collection(paths.forumCategories())
        .doc(thread.categoryId)
        .update({ threadCount: FieldValue.increment(-1) })
        .catch((err) => logger.warn("[forum] compteur de catégorie non mis à jour", err));
      details.categoryId = thread.categoryId;
      details.authorId = thread.authorId;
      break;
    }
    default:
      await tRef.update(THREAD_PATCH[data.action]);
  }

  await audit(ctx.uid, `forum.${data.action}`, data.postId ? paths.post(data.threadId, data.postId) : paths.thread(data.threadId), details);
  return { ok: true };
});

export const forumResolveReport = callable("forumResolveReport", { role: "moderator" }, async (data, ctx) => {
  const ref = db.collection(paths.reports()).doc(data.reportId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Signalement introuvable.");
  await ref.update({ status: data.status, resolvedBy: ctx.uid, resolvedAt: FieldValue.serverTimestamp() });
  await audit(ctx.uid, "forum.resolveReport", ref.path, {
    status: data.status,
    threadId: snap.data()?.threadId,
    postId: snap.data()?.postId ?? null,
  });
  return { ok: true };
});
