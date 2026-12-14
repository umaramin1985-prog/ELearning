import React, { useState, useEffect, useRef } from 'react';
import { db } from '../firebase';
import { collection, query, where, onSnapshot, doc, getDoc, setDoc, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { subscribeToActiveSessions } from '../services/liveSessionService';
import './NotificationDropdown.css';

const NotificationDropdown = () => {
    const [notifications, setNotifications] = useState([]);
    const [liveSessions, setLiveSessions] = useState([]);
    const [userSubscriptions, setUserSubscriptions] = useState([]);
    const [isOpen, setIsOpen] = useState(false);
    const { user } = useAuth();
    const navigate = useNavigate();
    const dropdownRef = useRef(null);
    const previousUnreadCountRef = useRef(0);
    const scheduledSessionsRef = useRef([]);
    const sentRemindersRef = useRef(new Set());

    const adminEmails = import.meta.env.VITE_ADMIN_EMAILS ? import.meta.env.VITE_ADMIN_EMAILS.split(',').map(e => e.trim().toLowerCase()) : [];
    const isAdmin = user && adminEmails.includes(user.email?.toLowerCase());

    useEffect(() => {
        if (!user) return;

        const notifCol = collection(db, 'notifications');
        let unsubUser, unsubAdmin;

        const handleSnapshot = (snapshot, isForAdmin = false) => {
            const newNotifs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setNotifications(prev => {
                const filtered = prev.filter(n => (isForAdmin ? n.userId !== 'admin' : n.userId === 'admin'));
                const merged = [...filtered, ...newNotifs];
                merged.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
                
                const currentUnreadCount = merged.filter(n => !n.read).length;
                if (currentUnreadCount > previousUnreadCountRef.current) {
                    try {
                        const AudioCtx = window.AudioContext || window.webkitAudioContext;
                        if (AudioCtx) {
                            const ctx = new AudioCtx();
                            const osc = ctx.createOscillator();
                            const gain = ctx.createGain();
                            osc.type = 'sine';
                            osc.frequency.setValueAtTime(880, ctx.currentTime);
                            gain.gain.setValueAtTime(0.08, ctx.currentTime);
                            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
                            osc.connect(gain);
                            gain.connect(ctx.destination);
                            osc.start();
                            osc.stop(ctx.currentTime + 0.25);
                        }
                    } catch (err) {
                        console.debug('Notification sound skipped:', err);
                    }
                }
                previousUnreadCountRef.current = currentUnreadCount;
                
                return merged;
            });
        };

        const qUser = query(notifCol, where('userId', '==', user.uid));
        unsubUser = onSnapshot(qUser, (snap) => handleSnapshot(snap, false));

        if (isAdmin) {
            const qAdmin = query(notifCol, where('userId', '==', 'admin'));
            unsubAdmin = onSnapshot(qAdmin, (snap) => handleSnapshot(snap, true));
        }

        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        
        // Live session data & real-time subscription updates
        const unsubSubs = onSnapshot(
            query(collection(db, 'subscriptions'), where('userId', '==', user.uid)),
            (snap) => {
                setUserSubscriptions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            },
            (error) => console.error("Error listening to subscriptions:", error)
        );

        const unsubscribeLive = subscribeToActiveSessions((sessions) => {
            setLiveSessions(sessions);
        });

        // 15-minute pre-class reminder watcher for both instructors (admin) and students
        const REMINDER_WINDOW_MS = 15 * 60 * 1000;
        const checkUpcomingReminders = async () => {
            const now = Date.now();
            const seenKeys = new Set();

            for (const sess of scheduledSessionsRef.current) {
                const startMs = typeof sess.startTime?.toMillis === 'function'
                    ? sess.startTime.toMillis()
                    : sess.startTime?.seconds
                        ? sess.startTime.seconds * 1000
                        : sess.startTime
                            ? new Date(sess.startTime).getTime()
                            : 0;

                const msUntilStart = startMs - now;
                if (!startMs || msUntilStart <= 0 || msUntilStart > REMINDER_WINDOW_MS) {
                    continue;
                }

                const dedupeKey = isAdmin ? (sess.batchGroupId || sess.id) : sess.id;
                if (seenKeys.has(dedupeKey)) continue;
                seenKeys.add(dedupeKey);

                const reminderId = isAdmin
                    ? `reminder_15m_${dedupeKey}_admin`
                    : `reminder_15m_${sess.id}_${user.uid}`;

                if (sentRemindersRef.current.has(reminderId)) continue;
                sentRemindersRef.current.add(reminderId);

                try {
                    const notifRef = doc(db, 'notifications', reminderId);
                    const existingSnap = await getDoc(notifRef);
                    if (existingSnap.exists()) continue;

                    const minsLeft = Math.max(1, Math.ceil(msUntilStart / 60000));
                    const startTimeStr = new Date(startMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    const classSuffix = sess.className ? ` (${sess.className})` : '';

                    await setDoc(notifRef, {
                        userId: isAdmin ? 'admin' : user.uid,
                        type: 'session',
                        title: `Class Starting in ${minsLeft} min`,
                        message: `"${sess.title}"${classSuffix} starts at ${startTimeStr}.`,
                        read: false,
                        createdAt: serverTimestamp(),
                        link: isAdmin ? '/admin' : '/courses#myschedule'
                    });
                } catch (err) {
                    sentRemindersRef.current.delete(reminderId);
                    console.error('Error creating 15-minute class reminder:', err);
                }
            }
        };

        const sessionsQuery = isAdmin
            ? collection(db, 'sessions')
            : query(collection(db, 'sessions'), where('userId', '==', user.uid));

        const unsubSessions = onSnapshot(
            sessionsQuery,
            (snap) => {
                scheduledSessionsRef.current = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                checkUpcomingReminders();
            },
            (err) => console.error('Error listening to scheduled sessions for reminders:', err)
        );

        const reminderInterval = window.setInterval(checkUpcomingReminders, 20000);
        
        return () => {
            unsubUser();
            if (unsubAdmin) unsubAdmin();
            unsubSubs();
            unsubscribeLive();
            unsubSessions();
            window.clearInterval(reminderInterval);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [user, isAdmin]);

    const markAsRead = async (id, link) => {
        if (id && id.toString().startsWith('live-')) {
            if (link) {
                navigate(link);
                setIsOpen(false);
            }
            return;
        }
        try {
            await updateDoc(doc(db, 'notifications', id), { read: true });
            if (link) {
                navigate(link);
                setIsOpen(false);
            }
        } catch (error) {
            console.error('Error marking as read', error);
        }
    };

    const clearAllRead = async () => {
        const readNotifications = notifications.filter(n => n.read);
        if (readNotifications.length === 0) return;
        
        try {
            const batch = writeBatch(db);
            readNotifications.forEach(n => {
                batch.delete(doc(db, 'notifications', n.id));
            });
            await batch.commit();
        } catch (error) {
            console.error('Error clearing read notifications', error);
        }
    };

    const accessibleLiveSessions = (!user || isAdmin) ? [] : liveSessions.filter(session => {
        if (session.courseId === 'direct' && session.sectionId === user?.uid) {
            return true;
        }
        if (session.courseId === 'class' && Array.isArray(session.studentIds) && session.studentIds.includes(user?.uid)) {
            return true;
        }
        return userSubscriptions.some(sub => 
            sub.courseId === session.courseId && 
            (sub.sectionId === 'all' || session.sectionId === 'all' || sub.sectionId === session.sectionId)
        );
    }).sort((a, b) => {
        const timeA = typeof a.startedAt?.toMillis === 'function' ? a.startedAt.toMillis() : 0;
        const timeB = typeof b.startedAt?.toMillis === 'function' ? b.startedAt.toMillis() : 0;
        return timeB - timeA;
    }).slice(0, 1);

    const liveNotifications = accessibleLiveSessions.map(session => ({
        id: `live-${session.id}`,
        type: 'session',
        title: `LIVE NOW: ${session.title}`,
        message: 'A live session is currently in progress. Click to join.',
        createdAt: session.startedAt,
        read: false,
        link: `/live-class/${session.roomId}`
    }));

    const allNotifications = [...liveNotifications, ...notifications];
    const unreadCount = allNotifications.filter(n => !n.read).length;

    return (
        <div className="notification-dropdown-container" ref={dropdownRef}>
            <button className="notification-bell" onClick={() => setIsOpen(!isOpen)}>
                <i className="fa-solid fa-bell"></i>
                {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
            </button>

            {isOpen && (
                <div className="notification-dropdown-menu">
                    <div className="notification-header">
                        <h4>Notifications</h4>
                        <button className="clear-all-btn" onClick={clearAllRead} title="Clear Read Notifications">
                            <i className="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                    <div className="notification-list">
                        {allNotifications.length === 0 ? (
                            <div className="notification-empty">No notifications</div>
                        ) : (
                            allNotifications.map(notif => (
                                <div 
                                    key={notif.id} 
                                    className={`notification-item ${!notif.read ? 'unread' : ''}`}
                                    onClick={() => markAsRead(notif.id, notif.link)}
                                >
                                    <div className="notification-icon">
                                        {notif.type === 'session' ? (
                                            <i className="fa-solid fa-video"></i>
                                        ) : notif.type === 'completion' ? (
                                            <i className="fa-solid fa-graduation-cap" style={{ color: '#10b981' }}></i>
                                        ) : (
                                            <i className="fa-solid fa-envelope"></i>
                                        )}
                                    </div>
                                    <div className="notification-content">
                                        <div className="notification-title">{notif.title}</div>
                                        <div className="notification-message">{notif.message}</div>
                                        <div className="notification-time">
                                            {notif.createdAt
                                                ? new Date(
                                                      typeof notif.createdAt.toMillis === 'function'
                                                          ? notif.createdAt.toMillis()
                                                          : notif.createdAt.seconds
                                                            ? notif.createdAt.seconds * 1000
                                                            : notif.createdAt
                                                  ).toLocaleString()
                                                : 'Just now'}
                                        </div>
                                    </div>
                                    {!notif.read && <div className="notification-dot"></div>}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default NotificationDropdown;
