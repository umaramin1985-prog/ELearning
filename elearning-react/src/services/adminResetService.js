import { db } from '../firebase';
import { collection, getDocs, query, where, writeBatch } from 'firebase/firestore';

const BATCH_LIMIT = 450;

const TOP_LEVEL_COLLECTIONS = [
    'subscriptions',
    'transactions',
    'sessions',
    'liveSessions',
    'ratings',
    'messages',
    'users'
];

const deleteRefsInBatches = async (refs) => {
    let deleted = 0;
    for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
        const chunk = refs.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        await batch.commit();
        deleted += chunk.length;
    }
    return deleted;
};

/**
 * TEMPORARY ADMIN UTILITY:
 * Attempts to delete every document across all Firestore collections and nested subcollections.
 * Processes each collection independently so permission rules on one collection do not block others,
 * and reports any blocked collections cleanly.
 */
export const clearAllFirestoreData = async (currentUid = null) => {
    let deletedCount = 0;
    const clearedCollections = [];
    const blockedCollections = [];

    const runStep = async (label, fn) => {
        try {
            const count = await fn();
            deletedCount += count;
            clearedCollections.push({ name: label, count });
        } catch (err) {
            console.error(`Failed clearing "${label}":`, err);
            blockedCollections.push({ name: label, message: err?.message || 'Permission denied' });
        }
    };

    // 1. Nested subcollections under chats/{userId}/messages
    await runStep('chats', async () => {
        const refs = [];
        const chatsSnap = await getDocs(collection(db, 'chats'));
        for (const chatDoc of chatsSnap.docs) {
            const messagesSnap = await getDocs(collection(db, `chats/${chatDoc.id}/messages`));
            messagesSnap.docs.forEach((msgDoc) => refs.push(msgDoc.ref));
            refs.push(chatDoc.ref);
        }
        return deleteRefsInBatches(refs);
    });

    // 2. Nested subcollections under courses/{courseId}/sections
    await runStep('courses', async () => {
        const refs = [];
        const coursesSnap = await getDocs(collection(db, 'courses'));
        for (const courseDoc of coursesSnap.docs) {
            const sectionsSnap = await getDocs(collection(db, `courses/${courseDoc.id}/sections`));
            sectionsSnap.docs.forEach((secDoc) => refs.push(secDoc.ref));
            refs.push(courseDoc.ref);
        }
        return deleteRefsInBatches(refs);
    });

    // 3. Notifications (try full collection first; fall back to admin + current user queries if rules scope by userId)
    await runStep('notifications', async () => {
        try {
            const snap = await getDocs(collection(db, 'notifications'));
            return await deleteRefsInBatches(snap.docs.map((d) => d.ref));
        } catch (fullErr) {
            const queries = [query(collection(db, 'notifications'), where('userId', '==', 'admin'))];
            if (currentUid) {
                queries.push(query(collection(db, 'notifications'), where('userId', '==', currentUid)));
            }
            const seen = new Map();
            let scopedSucceeded = false;
            for (const q of queries) {
                try {
                    const snap = await getDocs(q);
                    scopedSucceeded = true;
                    snap.docs.forEach((d) => seen.set(d.id, d.ref));
                } catch {
                    // ignore individual scoped query failure
                }
            }
            if (seen.size > 0) {
                deletedCount += await deleteRefsInBatches(Array.from(seen.values()));
            }
            if (!scopedSucceeded) throw fullErr;
            // Re-throw so caller knows non-admin user notifications may still exist under current rules
            throw fullErr;
        }
    });

    // 4. Remaining top-level collections (delete users last so admin-doc checks stay valid during earlier deletes)
    for (const colName of TOP_LEVEL_COLLECTIONS) {
        await runStep(colName, async () => {
            const snap = await getDocs(collection(db, colName));
            return deleteRefsInBatches(snap.docs.map((d) => d.ref));
        });
    }

    const usersCleared = clearedCollections.some((c) => c.name === 'users');
    return { deletedCount, clearedCollections, blockedCollections, usersCleared };
};
