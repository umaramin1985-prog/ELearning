import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import './PaymentModal.css';
import { useAuth } from '../contexts/AuthContext';
import { COURSE_MODULES, formatSlotRange, getEarlyBirdStatus, getDealStatus, getDiscountedPrice } from '../services/classService';

const PaymentModal = ({ isOpen, onClose, amount, itemDescription, paymentData, upcomingClasses = [] }) => {
    const [loading, setLoading] = useState(false);
    const [selectedClassId, setSelectedClassId] = useState('');
    const { user } = useAuth();

    useEffect(() => {
        if (isOpen) {
            setSelectedClassId(upcomingClasses.length > 0 ? upcomingClasses[0].id : '');
        }
    }, [isOpen, upcomingClasses]);

    if (!isOpen) return null;

    const selectedClass = upcomingClasses.find(c => c.id === selectedClassId) || null;
    const isSingleModule = paymentData?.sectionId && paymentData.sectionId !== 'all';
    const pricing = getDiscountedPrice(amount, selectedClass, paymentData?.sectionId || 'all');

    const handlePayment = async (e) => {
        e.preventDefault();
        if (!user) {
            alert('Please sign in to complete your purchase.');
            return;
        }
        if (!selectedClass) {
            alert('Please select an upcoming class before proceeding to payment.');
            return;
        }
        setLoading(true);

        try {
            const response = await fetch('/api/create-checkout-session', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    ...paymentData,
                    amount: pricing.finalPrice,
                    classId: selectedClass.id,
                    className: selectedClass.name,
                    earlyBirdApplied: pricing.earlyBirdApplied,
                    earlyBirdDiscount: pricing.earlyBirdDiscount,
                    dealApplied: pricing.dealApplied,
                    dealTitle: pricing.dealTitle,
                    dealDiscount: pricing.dealDiscount,
                    userId: user.uid,
                }),
            });

            const rawText = await response.text();
            let data = {};
            try {
                data = rawText ? JSON.parse(rawText) : {};
            } catch {
                data = { error: rawText || `Server returned HTTP ${response.status}` };
            }
            
            if (response.ok && data.url) {
                window.location.href = data.url;
            } else {
                console.error("No URL returned from checkout session API. Server said:", data.error || data);
                alert(`Payment initiation failed: ${data.error || "Unknown error"}`);
                setLoading(false);
            }
        } catch (err) {
            console.error("Payment error:", err);
            alert(`Payment initiation failed: ${err.message}`);
            setLoading(false);
        }
    };

    return createPortal(
        <div className="payment-modal-overlay" onClick={onClose}>
            <div
                className="payment-modal-content"
                style={{ maxWidth: '580px', maxHeight: 'calc(100vh - 3rem)', overflowY: 'auto' }}
                onClick={(e) => e.stopPropagation()}
                data-lenis-prevent
            >
                <button className="payment-modal-close" onClick={onClose}>&times;</button>
                <h2>Secure Checkout</h2>
                <p className="payment-description">{itemDescription}</p>
                {pricing.discount > 0 ? (
                    <div style={{ marginBottom: '1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '1.25rem', color: 'var(--text-light)', textDecoration: 'line-through', opacity: 0.7 }}>
                                ${pricing.basePrice} CAD
                            </span>
                            <span className="payment-amount" style={{ marginBottom: 0 }}>
                                ${pricing.finalPrice} <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-light)' }}>CAD</span>
                            </span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.4rem' }}>
                            {pricing.dealApplied && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.65rem', borderRadius: '16px', fontSize: '0.78rem', fontWeight: 700, background: 'rgba(168, 85, 247, 0.14)', color: '#a855f7', border: '1px solid rgba(168, 85, 247, 0.35)' }}>
                                    <i className="fa-solid fa-tag"></i> {pricing.dealTitle}: -${pricing.dealDiscount}
                                </div>
                            )}
                            {pricing.earlyBirdApplied && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.22rem 0.65rem', borderRadius: '16px', fontSize: '0.78rem', fontWeight: 700, background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                                    <i className="fa-solid fa-bolt"></i> Early Bird: -${pricing.earlyBirdDiscount} ({pricing.remaining} {pricing.remaining === 1 ? 'spot' : 'spots'} left)
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="payment-amount">${pricing.finalPrice} <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-light)' }}>CAD</span></div>
                )}

                <div style={{ textAlign: 'left', marginBottom: '1.25rem' }}>
                    <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-main)', fontSize: '0.92rem' }}>
                        <i className="fa-solid fa-calendar-check" style={{ color: 'var(--primary-color)', marginRight: '0.4rem' }}></i>
                        Select an Upcoming Class (Not Yet Started)
                    </label>

                    {upcomingClasses.length === 0 ? (
                        <div style={{ padding: '1rem', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)', color: 'var(--text-main)', fontSize: '0.88rem' }}>
                            No upcoming classes are currently open for registration. Please check back once the instructor schedules the next cohort or contact us.
                        </div>
                    ) : (
                        <>
                            <select
                                value={selectedClassId}
                                onChange={(e) => setSelectedClassId(e.target.value)}
                                required
                                style={{
                                    width: '100%',
                                    padding: '0.7rem 0.9rem',
                                    borderRadius: '8px',
                                    border: '1px solid var(--border-color)',
                                    background: 'var(--bg-main)',
                                    color: 'var(--text-main)',
                                    marginBottom: '0.85rem',
                                    fontWeight: 600
                                }}
                            >
                                {upcomingClasses.map(cls => {
                                    const eb = getEarlyBirdStatus(cls);
                                    const deal = getDealStatus(cls);
                                    const tags = [];
                                    if (!isSingleModule && deal.active) tags.push(`${deal.title} -$${deal.discount}`);
                                    if (!isSingleModule && eb.active) tags.push(`Early Bird -$${eb.discount} (${eb.remaining} left)`);
                                    const promoTag = tags.length > 0 ? ` • ${tags.join(' + ')}` : '';
                                    return (
                                        <option key={cls.id} value={cls.id}>
                                            {cls.name} — Starts {new Date(cls.startDateMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}{promoTag}
                                        </option>
                                    );
                                })}
                            </select>

                            {selectedClass?.moduleSchedule && (
                                <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: 'var(--bg-alt)', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}>
                                    <div style={{ fontWeight: 700, marginBottom: '0.45rem', color: 'var(--primary-color)' }}>
                                        {selectedClass.name} &mdash; 5-Module Schedule
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                        {COURSE_MODULES.map(mod => {
                                            const isTarget = !isSingleModule || paymentData.sectionId === mod.id;
                                            return (
                                                <div
                                                    key={mod.id}
                                                    style={{
                                                        display: 'flex',
                                                        justifyContent: 'space-between',
                                                        gap: '0.5rem',
                                                        flexWrap: 'wrap',
                                                        padding: '0.25rem 0.45rem',
                                                        borderRadius: '6px',
                                                        background: isSingleModule && isTarget ? 'rgba(var(--primary-rgb), 0.14)' : 'transparent',
                                                        opacity: isTarget ? 1 : 0.55
                                                    }}
                                                >
                                                    <span style={{ fontWeight: isTarget ? 600 : 400, color: 'var(--text-main)' }}>
                                                        Module {mod.num}: {mod.title}
                                                    </span>
                                                    <span style={{ color: 'var(--text-light)' }}>
                                                        {formatSlotRange(selectedClass.moduleSchedule[mod.id])}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="payment-methods">
                    <p style={{textAlign: 'center', marginBottom: '1rem', color: 'var(--text-light)', fontSize: '0.88rem'}}>
                        You will be redirected to Stripe&apos;s secure checkout page to complete your payment.
                    </p>
                </div>

                <form className="payment-form" onSubmit={handlePayment}>
                    <button
                        type="submit"
                        className="payment-submit-btn"
                        disabled={loading || !selectedClass}
                        style={{
                            background: '#635bff',
                            color: 'white',
                            opacity: (loading || !selectedClass) ? 0.55 : 1,
                            cursor: (loading || !selectedClass) ? 'not-allowed' : 'pointer'
                        }}
                    >
                        {loading ? 'Processing...' : `Pay $${pricing.finalPrice} CAD with Stripe`}
                    </button>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default PaymentModal;
