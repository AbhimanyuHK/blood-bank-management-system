'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../components/auth-provider';

const audiences = [
  { icon: '♡', title: 'Donate blood', text: 'Create your donor profile, find a nearby participating blood bank and manage donation appointments.', href: '/login?next=%2Fdonor', link: 'Open donor portal', tone: 'rose' },
  { icon: '＋', title: 'Request blood', text: 'Submit a personal blood request and follow its progress with clear status updates.', href: '/requests', link: 'Request blood', tone: 'sand' },
  { icon: '▦', title: 'Hospital network', text: 'Authorized hospital teams can coordinate requests, departments and fulfilment.', href: '/login?next=%2Fhospital', link: 'Hospital workspace', tone: 'blue' },
  { icon: '✚', title: 'Blood bank operations', text: 'Manage donor visits, collection, testing, component workflows and dispatch.', href: '/login?next=%2Fblood_bank', link: 'Blood bank workspace', tone: 'mint' },
  { icon: '⌘', title: 'Platform administration', text: 'Authorized platform owners can manage participating organizations and platform governance.', href: '/login?next=%2Fowner', link: 'Owner workspace', tone: 'blue' }
];

const steps = [
  ['01', 'Register or sign in', 'Create an account and access the services available to you.'],
  ['02', 'Choose your journey', 'Donate blood, request blood or work through an authorized organization.'],
  ['03', 'Stay informed', 'Follow appointments and request progress through a connected workflow.']
];

export default function PublicHome() {
  const { token, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && token && user) {
      const organizations = user.organizations || [];
      const destination = user.platformRoles?.length ? '/owner'
        : organizations.some(item => item.organizationType === 'BLOOD_BANK') ? '/blood_bank'
        : organizations.some(item => item.organizationType === 'HOSPITAL') ? '/hospital'
        : '/donor';
      router.replace(destination);
    }
  }, [loading, token, user, router]);

  if (loading || (token && user)) return <main className="loading">Restoring your BloodLink session…</main>;

  return (
    <main className="public-site">
      <header className="site-header">
        <a className="site-brand" href="/" aria-label="BloodLink home"><span className="site-brand-mark">✚</span><span>BloodLink</span></a>
        <nav className="site-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a><a href="#services">Services</a><a href="#network">Our network</a>
        </nav>
        <div className="site-header-actions"><a className="site-signin" href="/login">Sign in</a><a className="site-cta site-cta-small" href="/login?next=%2Fdonor">Get started <span>↗</span></a></div>
      </header>

      <section className="site-hero">
        <div className="site-hero-copy">
          <div className="site-kicker"><span className="site-live-dot" /> A connected blood-care network</div>
          <h1>Give blood.<br/><em>Give someone</em><br/>more tomorrows.</h1>
          <p className="site-hero-lede">A simpler way for donors, hospitals and blood banks to work together. Make every step clearer, more coordinated and easier to follow.</p>
          <div className="site-hero-actions"><a className="site-cta" href="/login?next=%2Fdonor">Become a donor <span>↗</span></a><a className="site-quiet-link" href="/requests">I need blood <span>→</span></a></div>
          <div className="site-trust-row"><span><b>01</b> Donor-first experience</span><span><b>02</b> Connected organizations</span><span><b>03</b> Responsible workflows</span></div>
        </div>
        <div className="site-hero-art" aria-label="Illustration representing blood donation and community care">
          <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
          <div className="hero-cross">✚</div>
          <div className="hero-drop"><span>♥</span></div>
          <div className="hero-note note-top"><span className="note-icon">♡</span><span><b>One donation</b><small>Can help save lives</small></span></div>
          <div className="hero-note note-bottom"><span className="note-check">✓</span><span><b>Care, connected</b><small>From donor to delivery</small></span></div>
          <div className="hero-art-caption">A little time.<br/><strong>A lasting impact.</strong></div>
        </div>
        <div className="site-hero-bottom"><span>BUILT AROUND PEOPLE</span><span>DONORS <i>·</i> HOSPITALS <i>·</i> BLOOD BANKS</span></div>
      </section>

      <section className="site-intro" id="how-it-works">
        <div><p className="site-eyebrow">HOW BLOODLINK WORKS</p><h2>One network.<br/><span>Many ways to make a difference.</span></h2></div>
        <p className="site-intro-copy">Whether you are giving blood, looking for support or coordinating care, BloodLink brings the right people and workflows together.</p>
      </section>
      <section className="site-steps">
        {steps.map(([number,title,text]) => <article className="site-step" key={number}><span className="step-number">{number}</span><div><h3>{title}</h3><p>{text}</p></div><span className="step-arrow">↗</span></article>)}
      </section>

      <section className="site-services" id="services">
        <div className="site-section-heading"><div><p className="site-eyebrow">SERVICES & WORKSPACES</p><h2>Designed for every<br/>part of the journey.</h2></div><p>One platform, with focused experiences for the people who use it.</p></div>
        <div className="site-audience-grid">
          {audiences.map(item => <article className={`site-audience-card ${item.tone}`} key={item.title}><span className="audience-icon">{item.icon}</span><h3>{item.title}</h3><p>{item.text}</p><a href={item.href}>{item.link} <span>→</span></a></article>)}
        </div>
      </section>

      <section className="site-network" id="network">
        <div className="network-symbol"><span>✚</span><i /><i /><i /></div>
        <div><p className="site-eyebrow">A SHARED RESPONSIBILITY</p><h2>Better coordination.<br/><em>More connected care.</em></h2><p>BloodLink supports a coordinated network while keeping sensitive operational and clinical actions within authorized roles. Clinical decisions remain with qualified professionals and approved policies.</p><a className="site-network-link" href="/login">Explore BloodLink <span>↗</span></a></div>
      </section>

      <section className="site-final-cta"><div><p className="site-eyebrow">YOUR NEXT STEP STARTS HERE</p><h2>Be part of the<br/>lifesaving connection.</h2></div><div><p>Start with the journey that brings you here. You can access other authorized workspaces when your account has the right membership.</p><a className="site-cta site-cta-light" href="/login?next=%2Fdonor">Get started <span>↗</span></a></div></section>
      <footer className="site-footer"><a className="site-brand" href="/"><span className="site-brand-mark">✚</span><span>BloodLink</span></a><span>Connecting donors, hospitals and blood banks.</span><div><a href="/requests">Request blood</a><a href="/login?next=%2Fdonor">Donor portal</a><a href="/login?next=%2Fblood_bank">Blood bank workspace</a><a href="/login?next=%2Fhospital">Hospital workspace</a><a href="/login?next=%2Fowner">Owner workspace</a></div><small>© {new Date().getFullYear()} BloodLink. All rights reserved.</small></footer>
    </main>
  );
}
