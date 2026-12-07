import { db } from '../firebase';
import { collection, doc, addDoc, getDocs, updateDoc, deleteDoc, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';

export const createSession = async (userId, courseId, sectionId, title, startTime, endTime, meetingLink) => {
    const sessionCol = collection(db, 'sessions');
    const docRef = await addDoc(sessionCol, {
        userId,
        courseId,
        sectionId,
        title,
        startTime,
        endTime,
        meetingLink,
        createdAt: serverTimestamp()
    });

    // Create a notification for the user
    await addDoc(collection(db, 'notifications'), {
        userId: userId,
        type: 'session',
        title: 'New Live Session Scheduled',
        message: `A session "${title}" has been scheduled.`,
        read: false,
        createdAt: serverTimestamp(),
        link: '/courses#myschedule'
    });

    return docRef.id;
};

export const createClassSession = async (classObj, title, startTime, endTime, meetingLink) => {
    const sessionCol = collection(db, 'sessions');
    const notifCol = collection(db, 'notifications');
    const studentIds = Array.isArray(classObj.studentIds) ? classObj.studentIds : [];
    const batchGroupId = `class_sess_${Date.now()}`;

    const createdDocs = await Promise.all(
        studentIds.map(async (studentId) => {
            const docRef = await addDoc(sessionCol, {
                userId: studentId,
                classId: classObj.id,
                className: classObj.name,
                batchGroupId,
                studentCount: studentIds.length,
                courseId: classObj.courseId || 'powerbi',
                sectionId: classObj.sectionId || 'all',
                title,
                startTime,
                endTime,
                meetingLink,
                createdAt: serverTimestamp()
            });

            await addDoc(notifCol, {
                userId: studentId,
                type: 'session',
                title: `Class Session Scheduled: ${classObj.name}`,
                message: `A session "${title}" has been scheduled for your class "${classObj.name}".`,
                read: false,
                createdAt: serverTimestamp(),
                link: '/courses#myschedule'
            });

            return docRef.id;
        })
    );

    return createdDocs[0] || batchGroupId;
};

export const updateSession = async (sessionId, data) => {
    const sessionRef = doc(db, 'sessions', sessionId);
    await updateDoc(sessionRef, data);
};

export const deleteSession = async (sessionId, relatedIds = []) => {
    const idsToDelete = Array.isArray(relatedIds) && relatedIds.length > 0 ? relatedIds : [sessionId];
    await Promise.all(idsToDelete.map(id => deleteDoc(doc(db, 'sessions', id))));
};

export const getUserSessions = async (userId) => {
    const sessionCol = collection(db, 'sessions');
    const q = query(sessionCol, where("userId", "==", userId));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
};

export const getAllSessions = async () => {
    const sessionCol = collection(db, 'sessions');
    const snapshot = await getDocs(sessionCol);
    const rawSessions = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

    // Deduplicate class batch sessions for the master admin calendar view
    const groupedByBatch = new Map();
    const result = [];

    for (const s of rawSessions) {
        if (s.batchGroupId) {
            if (!groupedByBatch.has(s.batchGroupId)) {
                const entry = {
                    ...s,
                    relatedSessionIds: [s.id],
                    studentIds: [s.userId]
                };
                groupedByBatch.set(s.batchGroupId, entry);
                result.push(entry);
            } else {
                const existing = groupedByBatch.get(s.batchGroupId);
                existing.relatedSessionIds.push(s.id);
                if (!existing.studentIds.includes(s.userId)) {
                    existing.studentIds.push(s.userId);
                }
            }
        } else {
            result.push(s);
        }
    }

    return result;
};

/**
 * Generates an array of YYYY-MM-DD strings for recurring sessions.
 */
export const generateRecurringDates = (startDateStr, recurrence = 'none', count = 1, weekdays = []) => {
    if (!startDateStr) return [];
    const [year, month, day] = startDateStr.split('-').map(Number);
    if (!year || !month || !day) return [];

    const total = recurrence === 'none' ? 1 : Math.min(52, Math.max(1, Number(count) || 1));
    const toISO = (d) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${dd}`;
    };

    if (recurrence === 'none' || total === 1) {
        return [startDateStr];
    }

    const dates = [];
    const start = new Date(year, month - 1, day);

    if (recurrence === 'weekly') {
        const activeDays = Array.isArray(weekdays) && weekdays.length > 0 ? weekdays : [start.getDay()];
        const cursor = new Date(start);
        let guard = 0;
        while (dates.length < total && guard < 400) {
            if (activeDays.includes(cursor.getDay())) {
                dates.push(toISO(cursor));
            }
            cursor.setDate(cursor.getDate() + 1);
            guard += 1;
        }
        return dates;
    }

    for (let i = 0; i < total; i += 1) {
        if (recurrence === 'daily') {
            const d = new Date(year, month - 1, day + i);
            dates.push(toISO(d));
        } else if (recurrence === 'biweekly') {
            const d = new Date(year, month - 1, day + i * 14);
            dates.push(toISO(d));
        } else if (recurrence === 'monthly') {
            const targetMonth = month - 1 + i;
            const targetYear = year + Math.floor(targetMonth / 12);
            const normMonth = ((targetMonth % 12) + 12) % 12;
            const maxDayInMonth = new Date(targetYear, normMonth + 1, 0).getDate();
            const clampedDay = Math.min(day, maxDayInMonth);
            dates.push(toISO(new Date(targetYear, normMonth, clampedDay)));
        }
    }
    return dates;
};

const commitBatchOps = async (ops) => {
    const BATCH_LIMIT = 450;
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        ops.slice(i, i + BATCH_LIMIT).forEach((fn) => fn(batch));
        await batch.commit();
    }
};

export const createRecurringSessions = async ({
    targetType,
    userId,
    classObj,
    courseId,
    sectionId,
    title,
    occurrences,
    meetingLink
}) => {
    const sessionCol = collection(db, 'sessions');
    const notifCol = collection(db, 'notifications');
    const recurrenceGroupId = `rec_${Date.now()}`;
    const ops = [];

    if (targetType === 'class') {
        const studentIds = Array.isArray(classObj?.studentIds) ? classObj.studentIds : [];
        if (studentIds.length === 0) {
            throw new Error('Selected class has no students enrolled.');
        }

        occurrences.forEach(({ start, end }, idx) => {
            const batchGroupId = `class_sess_${Date.now()}_${idx}`;
            studentIds.forEach((studentId) => {
                const ref = doc(sessionCol);
                ops.push((batch) =>
                    batch.set(ref, {
                        userId: studentId,
                        classId: classObj.id,
                        className: classObj.name,
                        batchGroupId,
                        recurrenceGroupId,
                        studentCount: studentIds.length,
                        courseId: classObj.courseId || 'powerbi',
                        sectionId: classObj.sectionId || 'all',
                        title,
                        startTime: start,
                        endTime: end,
                        meetingLink,
                        createdAt: serverTimestamp()
                    })
                );
            });
        });

        const firstDateLabel = occurrences[0]?.start.toLocaleDateString();
        studentIds.forEach((studentId) => {
            const notifRef = doc(notifCol);
            ops.push((batch) =>
                batch.set(notifRef, {
                    userId: studentId,
                    type: 'session',
                    title: `Recurring Class Scheduled: ${classObj.name}`,
                    message: `${occurrences.length} sessions for "${title}" have been scheduled starting ${firstDateLabel}.`,
                    read: false,
                    createdAt: serverTimestamp(),
                    link: '/courses#myschedule'
                })
            );
        });
    } else {
        occurrences.forEach(({ start, end }) => {
            const ref = doc(sessionCol);
            ops.push((batch) =>
                batch.set(ref, {
                    userId,
                    courseId,
                    sectionId,
                    title,
                    recurrenceGroupId,
                    startTime: start,
                    endTime: end,
                    meetingLink,
                    createdAt: serverTimestamp()
                })
            );
        });

        const firstDateLabel = occurrences[0]?.start.toLocaleDateString();
        const notifRef = doc(notifCol);
        ops.push((batch) =>
            batch.set(notifRef, {
                userId,
                type: 'session',
                title: 'Recurring Sessions Scheduled',
                message: `${occurrences.length} sessions for "${title}" have been scheduled starting ${firstDateLabel}.`,
                read: false,
                createdAt: serverTimestamp(),
                link: '/courses#myschedule'
            })
        );
    }

    await commitBatchOps(ops);
    return recurrenceGroupId;
};

export const deleteRecurringSeries = async (recurrenceGroupId) => {
    if (!recurrenceGroupId) return;
    const q = query(collection(db, 'sessions'), where('recurrenceGroupId', '==', recurrenceGroupId));
    const snapshot = await getDocs(q);
    await commitBatchOps(snapshot.docs.map((d) => (batch) => batch.delete(d.ref)));
};
