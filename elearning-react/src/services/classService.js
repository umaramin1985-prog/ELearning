import { db } from '../firebase';
import {
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    deleteDoc,
    query,
    where,
    serverTimestamp
} from 'firebase/firestore';
import { updateSubscriptionStatus } from './subscriptionService';

const DEFAULT_COURSE_ID = 'powerbi';

export const COURSE_MODULES = [
    { id: 'module-1', num: 1, title: 'Power Query & Data Cleaning (ETL)' },
    { id: 'module-2', num: 2, title: 'Power Pivot, DAX, and Data Analytics' },
    { id: 'module-3', num: 3, title: 'Data Visualization & Storytelling' },
    { id: 'module-4', num: 4, title: 'Data Modeling and Optimization' },
    { id: 'module-5', num: 5, title: 'Power BI Service & Publishing' }
];

export const parseSlotMs = (dateStr, startTimeStr, endTimeStr) => {
    if (typeof dateStr !== 'string' || typeof startTimeStr !== 'string' || typeof endTimeStr !== 'string') return null;
    if (!dateStr || !startTimeStr || !endTimeStr) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const [sh, sm] = startTimeStr.split(':').map(Number);
    const [eh, em] = endTimeStr.split(':').map(Number);
    if (!y || !m || !d || isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return null;
    const startMs = new Date(y, m - 1, d, sh, sm, 0, 0).getTime();
    const endMs = new Date(y, m - 1, d, eh, em, 0, 0).getTime();
    return { startMs, endMs };
};

export const formatSlotRange = (slot) => {
    if (!slot?.startMs || !slot?.endMs) return 'Not scheduled';
    const startDate = new Date(slot.startMs);
    const endDate = new Date(slot.endMs);
    const datePart = startDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    const startPart = startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const endPart = endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `${datePart} • ${startPart} – ${endPart}`;
};

export const getEarlyBirdStatus = (cls) => {
    if (!cls || !cls.earlyBirdEnabled) {
        return { enabled: false, active: false, discount: 0, limit: 0, claimed: 0, remaining: 0 };
    }
    const discount = Math.max(0, Number(cls.earlyBirdDiscount) || 0);
    const limit = Math.max(0, Math.floor(Number(cls.earlyBirdLimit) || 0));
    const claimed = Math.max(
        0,
        Math.floor(Number(cls.earlyBirdClaimedCount ?? (Array.isArray(cls.studentIds) ? cls.studentIds.length : 0)) || 0)
    );
    const remaining = Math.max(0, limit - claimed);
    return {
        enabled: true,
        active: discount > 0 && remaining > 0,
        discount,
        limit,
        claimed,
        remaining
    };
};

export const getDealStatus = (cls) => {
    if (!cls || !cls.dealEnabled) {
        return { enabled: false, active: false, title: '', discount: 0 };
    }
    const discount = Math.max(0, Number(cls.dealDiscount) || 0);
    const title = (cls.dealTitle || 'Special Deal').trim();
    return {
        enabled: true,
        active: discount > 0,
        title,
        discount
    };
};

export const getDiscountedPrice = (basePrice, cls, sectionId = 'all') => {
    const base = Math.max(0, Number(basePrice) || 0);
    if (sectionId !== 'all') {
        return {
            basePrice: base,
            discount: 0,
            finalPrice: base,
            earlyBirdApplied: false,
            earlyBirdDiscount: 0,
            remaining: 0,
            dealApplied: false,
            dealTitle: '',
            dealDiscount: 0
        };
    }
    const eb = getEarlyBirdStatus(cls);
    const deal = getDealStatus(cls);
    const ebAmt = eb.active ? eb.discount : 0;
    const dealAmt = deal.active ? deal.discount : 0;
    const totalDiscount = Math.min(base, ebAmt + dealAmt);
    const appliedEb = Math.min(base, ebAmt);
    const appliedDeal = Math.min(Math.max(0, base - appliedEb), dealAmt);
    return {
        basePrice: base,
        discount: totalDiscount,
        finalPrice: Math.max(0, base - totalDiscount),
        earlyBirdApplied: appliedEb > 0,
        earlyBirdDiscount: appliedEb,
        remaining: eb.remaining,
        dealApplied: appliedDeal > 0,
        dealTitle: appliedDeal > 0 ? deal.title : '',
        dealDiscount: appliedDeal
    };
};

export const validateClassModuleSchedule = (moduleSchedule = {}, existingClasses = [], ignoreClassId = null) => {
    const errorsByModule = {};
    const normalizedSchedule = {};
    const parsedSlots = [];

    for (const mod of COURSE_MODULES) {
        const entry = moduleSchedule[mod.id] || {};
        if (!entry.date || !entry.startTime || !entry.endTime) {
            errorsByModule[mod.id] = `Please select date, start time, and end time for Module ${mod.num}.`;
            continue;
        }
        const parsed = parseSlotMs(entry.date, entry.startTime, entry.endTime);
        if (!parsed) {
            errorsByModule[mod.id] = `Invalid date or time for Module ${mod.num}.`;
            continue;
        }
        if (parsed.endMs <= parsed.startMs) {
            errorsByModule[mod.id] = `End time must be after start time for Module ${mod.num}.`;
            continue;
        }
        const normalized = {
            date: entry.date,
            startTime: entry.startTime,
            endTime: entry.endTime,
            startMs: parsed.startMs,
            endMs: parsed.endMs
        };
        normalizedSchedule[mod.id] = normalized;
        parsedSlots.push({ mod, ...normalized });
    }

    // Check internal overlaps within the same class
    for (let i = 0; i < parsedSlots.length; i += 1) {
        for (let j = i + 1; j < parsedSlots.length; j += 1) {
            const a = parsedSlots[i];
            const b = parsedSlots[j];
            if (a.startMs < b.endMs && b.startMs < a.endMs) {
                const msgA = `Overlaps with Module ${b.mod.num} (${b.date} ${b.startTime}–${b.endTime}) in this class.`;
                const msgB = `Overlaps with Module ${a.mod.num} (${a.date} ${a.startTime}–${a.endTime}) in this class.`;
                if (!errorsByModule[a.mod.id]) errorsByModule[a.mod.id] = msgA;
                if (!errorsByModule[b.mod.id]) errorsByModule[b.mod.id] = msgB;
            }
        }
    }

    // Check overlaps against all other classes (single-tutor constraint)
    for (const other of existingClasses) {
        if (!other || other.id === ignoreClassId || !other.moduleSchedule) continue;
        for (const otherMod of COURSE_MODULES) {
            const otherSlot = other.moduleSchedule[otherMod.id];
            if (!otherSlot?.startMs || !otherSlot?.endMs) continue;
            for (const slot of parsedSlots) {
                if (slot.startMs < otherSlot.endMs && otherSlot.startMs < slot.endMs) {
                    if (!errorsByModule[slot.mod.id]) {
                        errorsByModule[slot.mod.id] =
                            `Tutor conflict with "${other.name}" (Module ${otherMod.num}: ${otherSlot.date} ${otherSlot.startTime}–${otherSlot.endTime}).`;
                    }
                }
            }
        }
    }

    const startDateMs = parsedSlots.length > 0 ? Math.min(...parsedSlots.map(s => s.startMs)) : null;
    const endDateMs = parsedSlots.length > 0 ? Math.max(...parsedSlots.map(s => s.endMs)) : null;

    return {
        valid: Object.keys(errorsByModule).length === 0 && parsedSlots.length === COURSE_MODULES.length,
        errorsByModule,
        normalizedSchedule,
        startDateMs,
        endDateMs
    };
};

const syncClassModuleSessions = async (classObj) => {
    if (!classObj?.id || !classObj.moduleSchedule) return;
    const sessionCol = collection(db, 'sessions');

    // Remove previous auto-synced sessions for this class
    try {
        const existingSnap = await getDocs(query(sessionCol, where('classId', '==', classObj.id), where('isClassModuleSchedule', '==', true)));
        await Promise.all(existingSnap.docs.map(d => deleteDoc(doc(db, 'sessions', d.id))));
    } catch (err) {
        console.warn('Could not clean previous class module sessions:', err);
    }

    const studentIds = Array.isArray(classObj.studentIds) ? classObj.studentIds : [];
    const targetUsers = studentIds.length > 0 ? studentIds : ['__class_placeholder__'];

    const writes = [];
    for (const mod of COURSE_MODULES) {
        const slot = classObj.moduleSchedule[mod.id];
        if (!slot?.startMs || !slot?.endMs) continue;
        const batchGroupId = `cls_sched_${classObj.id}_${mod.id}`;
        const start = new Date(slot.startMs);
        const end = new Date(slot.endMs);
        const title = `${classObj.name} — Module ${mod.num}: ${mod.title}`;

        for (const uid of targetUsers) {
            writes.push(
                addDoc(sessionCol, {
                    userId: uid,
                    classId: classObj.id,
                    className: classObj.name,
                    batchGroupId,
                    isClassModuleSchedule: true,
                    studentCount: studentIds.length,
                    courseId: classObj.courseId || DEFAULT_COURSE_ID,
                    sectionId: mod.id,
                    title,
                    startTime: start,
                    endTime: end,
                    meetingLink: '',
                    createdAt: serverTimestamp()
                })
            );
        }
    }
    await Promise.all(writes);
};

const readClassesFromCourseDoc = async (courseId = DEFAULT_COURSE_ID) => {
    const courseRef = doc(db, 'courses', courseId);
    const snap = await getDoc(courseRef);
    if (!snap.exists()) return [];
    const data = snap.data();
    return Array.isArray(data.classes) ? data.classes : [];
};

const writeClassesToCourseDoc = async (classesArray, courseId = DEFAULT_COURSE_ID) => {
    const courseRef = doc(db, 'courses', courseId);
    await setDoc(courseRef, { classes: classesArray }, { merge: true });
};

export const createClass = async (name, courseId = DEFAULT_COURSE_ID, sectionId = 'all', studentIds = [], moduleSchedule = null, promoConfig = null) => {
    const targetCourseId = courseId || DEFAULT_COURSE_ID;
    const allExisting = await getAllClasses();
    const validation = validateClassModuleSchedule(moduleSchedule || {}, allExisting, null);
    if (!validation.valid) {
        const firstErr = Object.values(validation.errorsByModule)[0] || 'All 5 modules must be scheduled without overlaps.';
        throw new Error(firstErr);
    }

    const ebEnabled = Boolean(promoConfig?.earlyBirdEnabled);
    const ebDiscount = ebEnabled ? Math.max(0, Number(promoConfig?.earlyBirdDiscount) || 0) : 0;
    const ebLimit = ebEnabled ? Math.max(0, Math.floor(Number(promoConfig?.earlyBirdLimit) || 0)) : 0;

    const dealEnabled = Boolean(promoConfig?.dealEnabled);
    const dealTitle = dealEnabled ? (promoConfig?.dealTitle || 'Special Deal').trim() : '';
    const dealDiscount = dealEnabled ? Math.max(0, Number(promoConfig?.dealDiscount) || 0) : 0;

    const existing = await readClassesFromCourseDoc(targetCourseId);
    const newClass = {
        id: `cls_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim(),
        courseId: targetCourseId,
        sectionId: 'all',
        studentIds: Array.isArray(studentIds) ? studentIds : [],
        moduleSchedule: validation.normalizedSchedule,
        startDateMs: validation.startDateMs,
        endDateMs: validation.endDateMs,
        earlyBirdEnabled: ebEnabled,
        earlyBirdDiscount: ebDiscount,
        earlyBirdLimit: ebLimit,
        earlyBirdClaimedCount: 0,
        dealEnabled,
        dealTitle,
        dealDiscount,
        status: 'active',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now()
    };
    await writeClassesToCourseDoc([newClass, ...existing], targetCourseId);
    await syncClassModuleSessions(newClass);
    return newClass.id;
};

export const getAllClasses = async () => {
    const coursesSnap = await getDocs(collection(db, 'courses'));
    let allClasses = [];
    coursesSnap.forEach(courseDoc => {
        const data = courseDoc.data();
        if (Array.isArray(data.classes)) {
            const normalized = data.classes.map(c => ({
                ...c,
                courseId: c.courseId || courseDoc.id,
                createdAt: c.createdAt || (c.createdAtMs ? { toDate: () => new Date(c.createdAtMs), toMillis: () => c.createdAtMs } : null)
            }));
            allClasses = [...allClasses, ...normalized];
        }
    });
    allClasses.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    return allClasses;
};

export const getUserClasses = async (userId) => {
    if (!userId) return [];
    const allClasses = await getAllClasses();
    return allClasses.filter(c => Array.isArray(c.studentIds) && c.studentIds.includes(userId));
};

export const getUpcomingClasses = async (courseId = DEFAULT_COURSE_ID) => {
    const allClasses = await getAllClasses();
    const now = Date.now();
    return allClasses
        .filter(c =>
            (c.courseId || DEFAULT_COURSE_ID) === courseId &&
            c.status !== 'completed' &&
            typeof c.startDateMs === 'number' &&
            c.startDateMs > now &&
            c.moduleSchedule
        )
        .sort((a, b) => a.startDateMs - b.startDateMs);
};

export const updateClass = async (classId, data) => {
    const targetCourseId = data.courseId || DEFAULT_COURSE_ID;
    const allExisting = await getAllClasses();

    let scheduleUpdates = {};
    if (data.moduleSchedule) {
        const validation = validateClassModuleSchedule(data.moduleSchedule, allExisting, classId);
        if (!validation.valid) {
            const firstErr = Object.values(validation.errorsByModule)[0] || 'All 5 modules must be scheduled without overlaps.';
            throw new Error(firstErr);
        }
        scheduleUpdates = {
            moduleSchedule: validation.normalizedSchedule,
            startDateMs: validation.startDateMs,
            endDateMs: validation.endDateMs
        };
    }

    const existing = await readClassesFromCourseDoc(targetCourseId);
    let updatedClass = null;
    const updated = existing.map(c => {
        if (c.id === classId) {
            updatedClass = { ...c, ...data, ...scheduleUpdates, sectionId: 'all', updatedAtMs: Date.now() };
            return updatedClass;
        }
        return c;
    });
    await writeClassesToCourseDoc(updated, targetCourseId);
    if (updatedClass && updatedClass.moduleSchedule) {
        await syncClassModuleSessions(updatedClass);
    }
};

export const enrollStudentInClass = async (classId, userId, courseId = DEFAULT_COURSE_ID, enrolledSectionId = 'all', options = {}) => {
    if (!classId || !userId) return null;
    const targetCourseId = courseId || DEFAULT_COURSE_ID;
    const existing = await readClassesFromCourseDoc(targetCourseId);
    let targetClass = null;

    const updated = existing.map(c => {
        if (c.id !== classId) return c;
        const currentStudents = Array.isArray(c.studentIds) ? c.studentIds : [];
        const isNewStudent = !currentStudents.includes(userId);
        const nextStudents = isNewStudent ? [...currentStudents, userId] : currentStudents;
        const prevClaimed = Math.max(0, Math.floor(Number(c.earlyBirdClaimedCount ?? 0) || 0));
        const shouldClaimEarlyBird = Boolean(options.earlyBirdApplied) && isNewStudent && c.earlyBirdEnabled;
        targetClass = {
            ...c,
            studentIds: nextStudents,
            earlyBirdClaimedCount: shouldClaimEarlyBird ? prevClaimed + 1 : prevClaimed,
            updatedAtMs: Date.now()
        };
        return targetClass;
    });

    if (!targetClass) return null;
    await writeClassesToCourseDoc(updated, targetCourseId);

    // Add student's calendar sessions for the enrolled module(s)
    if (targetClass.moduleSchedule) {
        const sessionCol = collection(db, 'sessions');
        const modsToSchedule = enrolledSectionId === 'all'
            ? COURSE_MODULES
            : COURSE_MODULES.filter(m => m.id === enrolledSectionId);

        const existingUserSessSnap = await getDocs(
            query(sessionCol, where('userId', '==', userId), where('classId', '==', classId))
        );
        const existingSections = new Set(existingUserSessSnap.docs.map(d => d.data().sectionId));

        await Promise.all(
            modsToSchedule.map(async (mod) => {
                if (existingSections.has(mod.id)) return;
                const slot = targetClass.moduleSchedule[mod.id];
                if (!slot?.startMs || !slot?.endMs) return;
                await addDoc(sessionCol, {
                    userId,
                    classId: targetClass.id,
                    className: targetClass.name,
                    batchGroupId: `cls_sched_${targetClass.id}_${mod.id}`,
                    isClassModuleSchedule: true,
                    studentCount: targetClass.studentIds.length,
                    courseId: targetCourseId,
                    sectionId: mod.id,
                    title: `${targetClass.name} — Module ${mod.num}: ${mod.title}`,
                    startTime: new Date(slot.startMs),
                    endTime: new Date(slot.endMs),
                    meetingLink: '',
                    createdAt: serverTimestamp()
                });
            })
        );

        const firstStartStr = targetClass.startDateMs
            ? new Date(targetClass.startDateMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
            : '';

        await addDoc(collection(db, 'notifications'), {
            userId,
            type: 'session',
            title: `Enrolled in Class: ${targetClass.name}`,
            message: `You are enrolled in "${targetClass.name}"${firstStartStr ? ` starting ${firstStartStr}` : ''}. View your schedule in My Schedule.`,
            read: false,
            createdAt: serverTimestamp(),
            link: '/courses#myschedule'
        });
    }

    return targetClass;
};

export const deleteClass = async (classId, courseId = DEFAULT_COURSE_ID) => {
    const existing = await readClassesFromCourseDoc(courseId);
    const filtered = existing.filter(c => c.id !== classId);
    await writeClassesToCourseDoc(filtered, courseId);
    try {
        const sessionSnap = await getDocs(query(collection(db, 'sessions'), where('classId', '==', classId), where('isClassModuleSchedule', '==', true)));
        await Promise.all(sessionSnap.docs.map(d => deleteDoc(doc(db, 'sessions', d.id))));
    } catch (err) {
        console.warn('Could not clean deleted class sessions:', err);
    }
};

export const updateClassCompletionStatus = async (classObj, newStatus, allSubscriptions = []) => {
    const targetCourseId = classObj.courseId || DEFAULT_COURSE_ID;
    const existing = await readClassesFromCourseDoc(targetCourseId);
    const updated = existing.map(c =>
        c.id === classObj.id
            ? {
                  ...c,
                  status: newStatus,
                  completedAtMs: newStatus === 'completed' ? Date.now() : null,
                  updatedAtMs: Date.now()
              }
            : c
    );
    await writeClassesToCourseDoc(updated, targetCourseId);

    const studentIds = Array.isArray(classObj.studentIds) ? classObj.studentIds : [];
    for (const studentId of studentIds) {
        const matchingSubs = allSubscriptions.filter(
            sub =>
                sub.userId === studentId &&
                sub.courseId === targetCourseId &&
                (sub.sectionId === classObj.sectionId || classObj.sectionId === 'all' || sub.sectionId === 'all')
        );

        if (matchingSubs.length > 0) {
            for (const sub of matchingSubs) {
                await updateSubscriptionStatus(sub.id, newStatus, {
                    userId: studentId,
                    courseId: targetCourseId,
                    sectionId: sub.sectionId
                });
            }
        } else if (newStatus === 'completed') {
            const courseName = targetCourseId === 'powerbi'
                ? 'Microsoft Power BI'
                : targetCourseId.toUpperCase();
            const sectionLabel = classObj.sectionId === 'all'
                ? 'Full Course'
                : classObj.sectionId.replace('module-', 'Module ');

            await addDoc(collection(db, 'notifications'), {
                userId: studentId,
                type: 'completion',
                title: `Class Completed: ${classObj.name}`,
                message: `Congratulations! Your instructor marked your class "${classObj.name}" (${courseName} - ${sectionLabel}) as completed.`,
                read: false,
                createdAt: serverTimestamp(),
                link: `/courses#${targetCourseId}`
            });
        }
    }
};
