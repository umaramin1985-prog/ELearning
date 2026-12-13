import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToActiveSessions } from '../services/liveSessionService';
import './GlobalLiveBanner.css';

const GlobalLiveBanner = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [liveSessions, setLiveSessions] = useState([]);
    const [userSubscriptions, setUserSubscriptions] = useState([]);
    const [userClasses, setUserClasses] = useState([]);

    const adminEmails = import.meta.env.VITE_ADMIN_EMAILS ? import.meta.env.VITE_ADMIN_EMAILS.split(',').map(e => e.trim().toLowerCase()) : [];
    const isAdmin = user && adminEmails.includes(user.email?.toLowerCase());

    useEffect(() => {
        if (!user) {
            setUserSubscriptions([]);
            setUserClasses([]);
            return;
        }

        const unsubSubs = onSnapshot(
            query(collection(db, 'subscriptions'), where('userId', '==', user.uid)),
            (snap) => {
                setUserSubscriptions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            },
            (err) => console.error('Error listening to subscriptions for banner:', err)
        );

        const unsubClasses = onSnapshot(
            collection(db, 'courses'),
            (snap) => {
                const enrolledClasses = [];
                snap.docs.forEach(courseDoc => {
                    const clsArr = courseDoc.data()?.classes;
                    if (Array.isArray(clsArr)) {
                        clsArr.forEach(cls => {
                            if (Array.isArray(cls.studentIds) && cls.studentIds.includes(user.uid)) {
                                enrolledClasses.push({ ...cls, courseId: cls.courseId || courseDoc.id });
                            }
                        });
                    }
                });
                setUserClasses(enrolledClasses);
            },
            (err) => console.error('Error listening to classes for banner:', err)
        );

        const unsubscribeLive = subscribeToActiveSessions((sessions) => {
            setLiveSessions(sessions);
        });

        return () => {
            unsubSubs();
            unsubClasses();
            unsubscribeLive();
        };
    }, [user]);

    if (!user || isAdmin || location.pathname.startsWith('/live-class')) {
        return null;
    }

    // Determine which live sessions the user can join
    const accessibleLiveSessions = liveSessions.filter(session => {
        if (session.courseId === 'direct' && session.sectionId === user?.uid) {
            return true;
        }
        if (session.courseId === 'class' && Array.isArray(session.studentIds) && session.studentIds.includes(user?.uid)) {
            return true;
        }
        const viaSub = userSubscriptions.some(sub =>
            sub.courseId === session.courseId &&
            (sub.sectionId === 'all' || session.sectionId === 'all' || sub.sectionId === session.sectionId)
        );
        const viaClass = userClasses.some(cls =>
            cls.courseId === session.courseId &&
            (cls.sectionId === 'all' || session.sectionId === 'all' || cls.sectionId === session.sectionId)
        );
        return viaSub || viaClass;
    }).sort((a, b) => {
        const timeA = typeof a.startedAt?.toMillis === 'function' ? a.startedAt.toMillis() : 0;
        const timeB = typeof b.startedAt?.toMillis === 'function' ? b.startedAt.toMillis() : 0;
        return timeB - timeA;
    }).slice(0, 1);

    if (accessibleLiveSessions.length === 0) {
        return null;
    }

    return (
        <div className="global-live-banner-container">
            {accessibleLiveSessions.map(session => (
                <div key={session.id} className="live-session-banner">
                    <div>
                        <h3 style={{margin: 0, color: 'white', display: 'flex', alignItems: 'center', gap: '10px'}}>
                            <span style={{display: 'inline-block', width: '10px', height: '10px', background: '#ef4444', borderRadius: '50%', animation: 'pulse 2s infinite'}}></span>
                            LIVE NOW: {session.title}
                        </h3>
                    </div>
                    <button className="btn" style={{background: 'white', color: 'var(--primary-color)', padding: '8px 20px'}} onClick={() => navigate(`/live-class/${session.roomId}`)}>
                        Join Live Class
                    </button>
                </div>
            ))}
        </div>
    );
};

export default GlobalLiveBanner;
