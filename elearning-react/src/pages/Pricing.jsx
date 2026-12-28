import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import SEO from '../components/SEO';
import { useAuth } from '../contexts/AuthContext';
import { getCourses, getSections } from '../services/courseService';
import { getUserSubscriptions } from '../services/subscriptionService';
import { getUpcomingClasses, COURSE_MODULES, formatSlotRange, getEarlyBirdStatus, getDealStatus, getDiscountedPrice } from '../services/classService';
import PaymentModal from '../components/PaymentModal';
import './Courses.css';

const Pricing = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [activeTab, setActiveTab] = useState('powerbi');
    const [courses, setCourses] = useState({});
    const [sections, setSections] = useState([]);
    const [userSubscriptions, setUserSubscriptions] = useState([]);
    const [upcomingClasses, setUpcomingClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isPaymentModalOpen, setPaymentModalOpen] = useState(false);
    const [paymentData, setPaymentData] = useState(null);

    useEffect(() => {
        const hash = location.hash.replace('#', '');
        if (['powerbi', 'sql', 'access', 'excel'].includes(hash)) {
            setActiveTab(hash);
        }
    }, [location.hash]);

    useEffect(() => {
        const initData = async () => {
            setLoading(true);
            setError(null);
            try {
                const courseData = await getCourses();
                const courseMap = {};
                courseData.forEach(c => courseMap[c.id] = c);
                setCourses(courseMap);

                const [courseSections, upcoming] = await Promise.all([
                    getSections(activeTab),
                    getUpcomingClasses(activeTab)
                ]);
                courseSections.sort((a, b) => a.id.localeCompare(b.id));
                setSections(courseSections);
                setUpcomingClasses(upcoming);

                if (user) {
                    const subs = await getUserSubscriptions(user.uid);
                    setUserSubscriptions(subs);
                }
            } catch (error) {
                console.error("Error loading pricing data:", error);
                setError(error.message || "Failed to load data.");
            } finally {
                setLoading(false);
            }
        };
        initData();
    }, [user, activeTab]);

    const hasAccess = (sectionId, type) => {
        if (!user) return false;
        return userSubscriptions.some(sub =>
            sub.courseId === activeTab &&
            (sub.sectionId === 'all' || sub.sectionId === sectionId) &&
            sub.type === type
        );
    };

    const handleSubscribe = (sectionId, type, amount, title) => {
        if (!user) {
            navigate('/signin');
            return;
        }
        setPaymentData({
            courseId: activeTab,
            sectionId,
            type,
            amount,
            title: `Subscription for ${title} (${type === 'video' ? 'Video Lectures' : 'Live Online'})`
        });
        setPaymentModalOpen(true);
    };

    const currentCourse = courses[activeTab] || { title: 'Course', overallVideoRate: 499, overallLiveRate: 999 };
    const overallVideoRate = currentCourse.overallVideoRate ?? 499;
    const overallLiveRate = currentCourse.overallLiveRate ?? 999;
    const promoCandidates = upcomingClasses
        .map(cls => ({
            cls,
            eb: getEarlyBirdStatus(cls),
            deal: getDealStatus(cls),
            videoPricing: getDiscountedPrice(overallVideoRate, cls, 'all'),
            livePricing: getDiscountedPrice(overallLiveRate, cls, 'all')
        }))
        .filter(item => item.livePricing.discount > 0)
        .sort((a, b) => b.livePricing.discount - a.livePricing.discount);
    const bestPromo = promoCandidates.length > 0 ? promoCandidates[0] : null;
    const discountedVideoRate = bestPromo ? bestPromo.videoPricing.finalPrice : overallVideoRate;
    const discountedLiveRate = bestPromo ? bestPromo.livePricing.finalPrice : overallLiveRate;

    return (
        <>
            <SEO
                title="Course Pricing | YYZ Data Matrix"
                description="Invest in your future with our Business Intelligence tracks."
            />
            <section className="section bg-light" style={{ padding: 'clamp(7.5rem, 11vw, 9rem) 0 4rem 0', minHeight: '80vh' }}>
                <div className="container" style={{ maxWidth: '1000px' }}>
                    <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                        <h1 style={{ fontSize: 'clamp(1.85rem, 5vw, 3rem)', color: 'var(--primary-color)', marginBottom: '0.75rem' }}>Invest in Yourself</h1>
                        <p style={{ fontSize: 'clamp(1rem, 2.5vw, 1.2rem)', color: 'var(--text-light)' }}>Choose the learning style that fits you best.</p>
                    </div>

                    <div className="dashboard-tabs" style={{ justifyContent: 'center', marginBottom: '3rem' }}>
                        <button className={`tab-btn ${activeTab === 'powerbi' ? 'active' : ''}`} onClick={() => setActiveTab('powerbi')}>
                            <i className="fa-solid fa-chart-simple"></i> Power BI
                        </button>
                        <button className={`tab-btn ${activeTab === 'sql' ? 'active' : ''}`} onClick={() => setActiveTab('sql')}>
                            <i className="fa-solid fa-database"></i> SQL
                        </button>
                        <button className={`tab-btn ${activeTab === 'access' ? 'active' : ''}`} onClick={() => setActiveTab('access')}>
                            <i className="fa-solid fa-table-list"></i> MS Access
                        </button>
                        <button className={`tab-btn ${activeTab === 'excel' ? 'active' : ''}`} onClick={() => setActiveTab('excel')}>
                            <i className="fa-solid fa-file-excel"></i> Excel
                        </button>
                    </div>

                    {error && (
                        <div className="admin-error" style={{ marginBottom: '2rem' }}>
                            {error}
                        </div>
                    )}

                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '2rem' }}>Loading pricing plans...</div>
                    ) : activeTab !== 'powerbi' ? (
                        <div className="glass-panel" style={{ textAlign: 'center', padding: '4rem 2rem', marginTop: '2rem' }}>
                            <i className={`fa-solid ${activeTab === 'sql' ? 'fa-database' : activeTab === 'access' ? 'fa-table-list' : 'fa-file-excel'}`} style={{ fontSize: '3rem', color: 'var(--primary-color)', marginBottom: '1rem' }}></i>
                            <h2>Pricing Coming Soon</h2>
                            <p style={{ color: 'var(--text-light)', marginTop: '1rem', maxWidth: '560px', marginInline: 'auto' }}>
                                We are currently finalizing the curriculum and pricing for this track. Request early access or custom coaching options below!
                            </p>
                            <button
                                className="btn btn-primary"
                                style={{ marginTop: '1.5rem' }}
                                onClick={() => navigate(`/contact?subject=${encodeURIComponent(`Early Access / Pricing Inquiry: ${activeTab.toUpperCase()} Track`)}`)}
                            >
                                <i className="fa-solid fa-bell" style={{ marginRight: '0.5rem' }}></i> Notify Me / Request Info
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* Upcoming Class Schedules Open for Registration */}
                            <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '2.5rem', border: '1px solid var(--border-color)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                                    <div>
                                        <h3 style={{ margin: 0, color: 'var(--secondary-color)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <i className="fa-solid fa-calendar-days" style={{ color: 'var(--primary-color)' }}></i>
                                            Upcoming Classes Open for Registration
                                        </h3>
                                        <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-light)', fontSize: '0.9rem' }}>
                                            All 5 modules are scheduled in advance with our instructor. You will select one of these upcoming classes at checkout.
                                        </p>
                                    </div>
                                    <span style={{ padding: '0.25rem 0.75rem', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 700, background: upcomingClasses.length > 0 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)', color: upcomingClasses.length > 0 ? '#10b981' : '#f59e0b' }}>
                                        {upcomingClasses.length} {upcomingClasses.length === 1 ? 'Class' : 'Classes'} Available
                                    </span>
                                </div>

                                {upcomingClasses.length === 0 ? (
                                    <div style={{ padding: '1rem', borderRadius: '10px', background: 'var(--bg-alt)', color: 'var(--text-light)', fontSize: '0.9rem' }}>
                                        No upcoming cohorts are currently open for registration. Please check back soon or contact us for the next start date.
                                    </div>
                                ) : (
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1rem' }}>
                                        {upcomingClasses.map(cls => {
                                            const eb = getEarlyBirdStatus(cls);
                                            const deal = getDealStatus(cls);
                                            const hasPromo = eb.active || deal.active;
                                            return (
                                            <div key={cls.id} style={{ padding: '1rem 1.15rem', borderRadius: '12px', background: 'var(--bg-alt)', border: `1px solid ${deal.active ? 'rgba(168, 85, 247, 0.45)' : eb.active ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-color)'}` }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.45rem', flexWrap: 'wrap' }}>
                                                    <strong style={{ color: 'var(--text-main)', fontSize: '1rem' }}>{cls.name}</strong>
                                                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981' }}>
                                                        Starts {new Date(cls.startDateMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                                    </span>
                                                </div>
                                                {hasPromo && (
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.6rem' }}>
                                                        {deal.active && (
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.65rem', borderRadius: '16px', fontSize: '0.76rem', fontWeight: 700, background: 'rgba(168, 85, 247, 0.14)', color: '#a855f7', border: '1px solid rgba(168, 85, 247, 0.35)' }}>
                                                                <i className="fa-solid fa-tag"></i>
                                                                {deal.title}: ${deal.discount} OFF Full Course
                                                            </div>
                                                        )}
                                                        {eb.active && (
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.65rem', borderRadius: '16px', fontSize: '0.76rem', fontWeight: 700, background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                                                                <i className="fa-solid fa-bolt"></i>
                                                                Early Bird: ${eb.discount} OFF &bull; {eb.remaining}/{eb.limit} left
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.8rem' }}>
                                                    {COURSE_MODULES.map(mod => (
                                                        <div key={mod.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                            <span style={{ fontWeight: 600, color: 'var(--primary-color)' }}>Module {mod.num}</span>
                                                            <span style={{ color: 'var(--text-light)' }}>{formatSlotRange(cls.moduleSchedule?.[mod.id])}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <h2 style={{ textAlign: 'center', marginBottom: '1rem', color: 'var(--secondary-color)' }}>Full Course Bundles</h2>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '2rem', marginTop: '2rem', paddingBottom: '2rem' }}>
                                {/* Video Tier */}
                                <div className="glass-panel" style={{ padding: '2rem 2rem 3rem 2rem', textAlign: 'center', display: 'flex', flexDirection: 'column', height: '100%', border: '2px solid var(--primary-color)' }}>
                                    <div style={{ display: 'inline-block', background: 'rgba(148, 163, 184, 0.16)', color: 'var(--text-light)', padding: '0.4rem 1.2rem', borderRadius: '20px', fontWeight: 'bold', fontSize: '0.85rem', marginBottom: '1.5rem', letterSpacing: '0.5px', alignSelf: 'center' }}>
                                        SELF-PACED
                                    </div>
                                    <h2>Self-Paced Video</h2>
                                    <div style={{ margin: '1.35rem 0' }}>
                                        {bestPromo ? (
                                            <>
                                            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: '0.65rem', flexWrap: 'wrap' }}>
                                                    <span style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--text-light)', textDecoration: 'line-through', opacity: 0.7 }}>
                                                        ${overallVideoRate}
                                                    </span>
                                                    <span style={{ fontSize: '3rem', fontWeight: '800', color: 'var(--text-main)' }}>
                                                        ${discountedVideoRate} <span style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-light)' }}>CAD</span>
                                                    </span>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.4rem' }}>
                                                    {bestPromo.deal.active && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.7rem', borderRadius: '16px', fontSize: '0.78rem', fontWeight: 700, background: 'rgba(168, 85, 247, 0.14)', color: '#a855f7', border: '1px solid rgba(168, 85, 247, 0.35)' }}>
                                                            <i className="fa-solid fa-tag"></i> {bestPromo.deal.title}: -${bestPromo.deal.discount}
                                                        </div>
                                                    )}
                                                    {bestPromo.eb.active && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.7rem', borderRadius: '16px', fontSize: '0.78rem', fontWeight: 700, background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                                                            <i className="fa-solid fa-bolt"></i> Early Bird: -${bestPromo.eb.discount} ({bestPromo.eb.remaining} left)
                                                        </div>
                                                    )}
                                                </div>
                                            </>
                                        ) : (
                                            <div style={{ fontSize: '3rem', fontWeight: '800', color: 'var(--text-main)' }}>
                                                ${overallVideoRate} <span style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-light)' }}>CAD</span>
                                            </div>
                                        )}
                                    </div>
                                    <p style={{ color: 'var(--text-light)', marginBottom: '2rem' }}>Lifetime access to all video lectures and project files.</p>
                                    <ul style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2.5rem', flex: 1 }}>
                                        <li><i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: '0.5rem' }}></i> Full Course Access</li>
                                        <li><i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: '0.5rem' }}></i> Downloadable Datasets</li>
                                        <li><i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: '0.5rem' }}></i> Certificate of Completion</li>
                                    </ul>
                                    <button
                                        className="btn btn-primary"
                                        style={{ width: '100%', padding: '1rem' }}
                                        disabled={hasAccess('all', 'video')}
                                        onClick={() => handleSubscribe('all', 'video', overallVideoRate, 'Full Course')}
                                    >
                                        {hasAccess('all', 'video') ? 'Enrolled (Video)' : 'Enroll in Video Course'}
                                    </button>
                                </div>

                                {/* Live Tier */}
                                <div className="glass-panel highlight-card" style={{ padding: '2rem 2rem 3rem 2rem', textAlign: 'center', display: 'flex', flexDirection: 'column', height: '100%', border: '2px solid var(--primary-color)' }}>
                                    <div style={{ display: 'inline-block', background: 'var(--primary-color)', color: 'white', padding: '0.4rem 1.2rem', borderRadius: '20px', fontWeight: 'bold', fontSize: '0.85rem', marginBottom: '1.5rem', letterSpacing: '0.5px', boxShadow: '0 4px 10px rgba(0,0,0,0.15)', alignSelf: 'center' }}>
                                        ★ RECOMMENDED
                                    </div>
                                    <h2>Live Coaching</h2>
                                    <div style={{ margin: '1.35rem 0' }}>
                                        {bestPromo ? (
                                            <>
                                                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: '0.65rem', flexWrap: 'wrap' }}>
                                                    <span style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--text-light)', textDecoration: 'line-through', opacity: 0.7 }}>
                                                        ${overallLiveRate}
                                                    </span>
                                                    <span style={{ fontSize: '3rem', fontWeight: '800', color: 'var(--primary-color)' }}>
                                                        ${discountedLiveRate} <span style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-light)' }}>CAD</span>
                                                    </span>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.4rem' }}>
                                                    {bestPromo.deal.active && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.7rem', borderRadius: '16px', fontSize: '0.78rem', fontWeight: 700, background: 'rgba(168, 85, 247, 0.14)', color: '#a855f7', border: '1px solid rgba(168, 85, 247, 0.35)' }}>
                                                            <i className="fa-solid fa-tag"></i> {bestPromo.deal.title}: -${bestPromo.deal.discount}
                                                        </div>
                                                    )}
                                                    {bestPromo.eb.active && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.7rem', borderRadius: '16px', fontSize: '0.78rem', fontWeight: 700, background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                                                            <i className="fa-solid fa-bolt"></i> Early Bird: -${bestPromo.eb.discount} ({bestPromo.eb.remaining} left)
                                                        </div>
                                                    )}
                                                </div>
                                            </>
                                        ) : (
                                            <div style={{ fontSize: '3rem', fontWeight: '800', color: 'var(--primary-color)' }}>
                                                ${overallLiveRate} <span style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-light)' }}>CAD</span>
                                            </div>
                                        )}
                                    </div>
                                    <p style={{ color: 'var(--text-light)', marginBottom: '2rem' }}>Everything in Video, plus live 1-on-1 mentorship.</p>
                                    <ul style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2.5rem', flex: 1 }}>
                                        <li><i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: '0.5rem' }}></i> <strong>Live 1-on-1 Sessions</strong></li>
                                        <li><i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: '0.5rem' }}></i> Resume & Portfolio Review</li>
                                        <li><i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: '0.5rem' }}></i> Direct Instructor Q&A</li>
                                        <li><i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: '0.5rem' }}></i> All Video Content Included</li>
                                    </ul>
                                    <button
                                        className="btn btn-primary"
                                        style={{ width: '100%', padding: '1rem', background: '#ff5722', boxShadow: '0 4px 15px rgba(255,87,34,0.4)' }}
                                        disabled={hasAccess('all', 'live')}
                                        onClick={() => handleSubscribe('all', 'live', overallLiveRate, 'Full Course')}
                                    >
                                        {hasAccess('all', 'live') ? 'Enrolled (Live)' : 'Enroll in Live Coaching'}
                                    </button>
                                </div>
                            </div>

                            <div style={{ marginTop: '5rem' }}>
                                <h2 style={{ textAlign: 'center', marginBottom: '1rem', color: 'var(--secondary-color)' }}>Individual Module Pricing</h2>
                                <p style={{ textAlign: 'center', color: 'var(--text-light)', marginBottom: '3rem' }}>Prefer to learn piecemeal? Purchase individual modules to suit your specific needs.</p>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                    {sections.length > 0 ? sections.map((section, idx) => (
                                        <div key={section.id} className="glass-panel" style={{ padding: 'clamp(1.2rem, 3vw, 1.5rem) clamp(1.2rem, 3vw, 2rem)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                                            <div style={{ flex: '1 1 min(100%, 240px)' }}>
                                                <h3 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>Module {idx + 1}: {section.title || `Module ${idx + 1}`}</h3>
                                                <p style={{ color: 'var(--text-light)', margin: 0, fontSize: '0.9rem' }}>Access specific topics only.</p>
                                            </div>
                                            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', width: 'auto' }}>
                                                <button
                                                    className="btn btn-secondary"
                                                    style={{ padding: '0.6rem 1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                                    disabled={hasAccess(section.id, 'video')}
                                                    onClick={() => handleSubscribe(section.id, 'video', section.videoRate ?? 99, `Module ${idx + 1}`)}
                                                >
                                                    <i className="fa-solid fa-video"></i> {hasAccess(section.id, 'video') ? 'Enrolled' : `Video ($${section.videoRate ?? 99} CAD)`}
                                                </button>
                                                <button
                                                    className="btn btn-primary"
                                                    style={{ padding: '0.6rem 1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                                    disabled={hasAccess(section.id, 'live')}
                                                    onClick={() => handleSubscribe(section.id, 'live', section.liveRate ?? 199, `Module ${idx + 1}`)}
                                                >
                                                    <i className="fa-solid fa-headset"></i> {hasAccess(section.id, 'live') ? 'Enrolled' : `Live ($${section.liveRate ?? 199} CAD)`}
                                                </button>
                                            </div>
                                        </div>
                                    )) : (
                                        <div style={{ textAlign: 'center', color: 'var(--text-light)' }}>
                                            Module pricing is not available yet for this track.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {paymentData && (
                    <PaymentModal
                        isOpen={isPaymentModalOpen}
                        onClose={() => setPaymentModalOpen(false)}
                        amount={paymentData.amount}
                        itemDescription={paymentData.title}
                        paymentData={paymentData}
                        upcomingClasses={upcomingClasses}
                    />
                )}
            </section>
        </>
    );
};

export default Pricing;
