import Brand from '../components/Brand';

export default function Landing({ onGetStarted }) {
  return <div className="landing-page">
    <header className="site-header"><Brand /><div className="header-actions"><a href="#a-shared-space">A shared space</a><button onClick={onGetStarted}>Log in <span aria-hidden="true">↗</span></button></div></header>
    <main>
      <section className="landing-hero">
        <div className="hero-copy"><p className="eyebrow"><span className="small-dot" /> A little room for your ideas</p><h1>Good ideas deserve<br />a <em>shared page.</em></h1><p className="hero-description">A quiet place to collect your thoughts, find the right words, and make something together.</p><button className="primary hero-cta" onClick={onGetStarted}>Start writing <span aria-hidden="true">↗</span></button><p className="hero-footnote">Your own space. A little better together.</p></div>
        <div className="hero-preview" aria-label="Example of a shared OurPad note">
          <div className="preview-caption"><span className="eyebrow">A page of possibilities</span><span className="preview-page-number">01 /</span></div>
          <article className="preview-paper"><div className="preview-paper-top"><span className="eyebrow">Our next little adventure</span><span className="small-dot" /></div><h2>Somewhere new.<br />Something together.</h2><p>Let’s leave a little room for the unplanned.</p><ul><li>A slow morning, coffee in hand</li><li>That bookshop around the corner</li><li>A good idea we haven’t had yet</li></ul><div className="preview-note">The best part? We’re writing it together.</div><div className="preview-collaborators"><span className="preview-avatar">J</span><span className="preview-avatar alternate">M</span><span>Two minds, one page.</span></div></article>
          <p className="preview-bottom">From the first thought to the next chapter.</p>
        </div>
      </section>
      <section className="landing-features" id="a-shared-space" aria-labelledby="features-title"><div className="features-heading"><p className="eyebrow">Less noise. More room.</p><h2 id="features-title">For the things<br />worth putting into words.</h2></div><div className="feature-list"><article><span className="feature-number">01</span><div><h3>Find your flow.</h3><p>A simple writing space with just the formatting you need. Start with a sentence and see where it takes you.</p></div></article><article><span className="feature-number">02</span><div><h3>Bring someone along.</h3><p>Share a note with a friend. Write on the same page and see each other’s ideas as they happen.</p></div></article><article><span className="feature-number">03</span><div><h3>Choose your circle.</h3><p>Keep a note to yourself, or give someone permission to read or edit. You decide who comes in.</p></div></article></div></section>
    </main>
    <footer className="site-footer"><Brand /><p>A place to think, together.</p><span>© {new Date().getFullYear()} OurPad</span></footer>
  </div>;
}
