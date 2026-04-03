import React from "react";

const Landing = ({ onGetStarted }) => {
  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-800">
      {/* Navigation Bar */}
      <nav className="flex justify-between items-center p-6 max-w-6xl mx-auto">
        <div className="text-2xl font-extrabold tracking-tighter text-blue-600">
          OurPad.
        </div>
        <button
          onClick={onGetStarted}
          className="text-sm font-semibold text-gray-600 hover:text-blue-600 transition-colors"
        >
          Login / Sign Up
        </button>
      </nav>

      {/* Hero Section */}
      <main className="flex flex-col items-center justify-center text-center px-4 pt-20 pb-32 max-w-4xl mx-auto">
        <div className="inline-block mb-4 px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-sm font-semibold tracking-wide">
          v1.0 is now live 🚀
        </div>
        <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-8">
          Write together, <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-purple-600">
            in real-time.
          </span>
        </h1>
        <p className="text-xl text-gray-500 mb-10 max-w-2xl leading-relaxed">
          The fast, secure, and beautiful way to capture your thoughts.
          Collaborate instantly with your team using our live WebSockets engine.
        </p>
        <button
          onClick={onGetStarted}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 px-10 rounded-full text-lg shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-1"
        >
          Start Writing for Free
        </button>
      </main>

      {/* Features Grid */}
      <section className="bg-white py-20 border-t border-gray-200">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-12">
          {/* Feature 1 */}
          <div className="text-center md:text-left">
            <div className="bg-blue-100 w-12 h-12 rounded-lg flex items-center justify-center text-blue-600 text-2xl mb-4 mx-auto md:mx-0">
              ⚡
            </div>
            <h3 className="text-xl font-bold mb-2">Instant Sync</h3>
            <p className="text-gray-500 leading-relaxed">
              Never refresh again. Powered by Socket.io, every keystroke syncs
              across all your devices the millisecond it happens.
            </p>
          </div>

          {/* Feature 2 */}
          <div className="text-center md:text-left">
            <div className="bg-purple-100 w-12 h-12 rounded-lg flex items-center justify-center text-purple-600 text-2xl mb-4 mx-auto md:mx-0">
              🔒
            </div>
            <h3 className="text-xl font-bold mb-2">Secure by Default</h3>
            <p className="text-gray-500 leading-relaxed">
              Your data is yours. Enterprise-grade JWT authentication and bcrypt
              password hashing keep your workspace completely private.
            </p>
          </div>

          {/* Feature 3 */}
          <div className="text-center md:text-left">
            <div className="bg-green-100 w-12 h-12 rounded-lg flex items-center justify-center text-green-600 text-2xl mb-4 mx-auto md:mx-0">
              ✍️
            </div>
            <h3 className="text-xl font-bold mb-2">Rich Markdown</h3>
            <p className="text-gray-500 leading-relaxed">
              Focus on your ideas, not the formatting. A clean, block-based rich
              text editor built on top of TipTap.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="text-center py-8 text-gray-400 text-sm">
        <p>© {new Date().getFullYear()} OurPad. Built from scratch.</p>
      </footer>
    </div>
  );
};

export default Landing;
