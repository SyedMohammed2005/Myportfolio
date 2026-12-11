import { useState, useEffect, lazy, Suspense } from 'react';
import AIStudioGrid from './components/AIStudioGrid';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import AboutSkills from './components/AboutSkills';
import Projects from './components/Projects';
import Contact from './components/Contact';
import Footer from './components/Footer';
import { PortfolioProvider, usePortfolio } from './context/PortfolioContext';
import { SmoothScrollProvider } from './context/SmoothScrollContext';

const SettingsModal = lazy(() => import('./components/SettingsModal'));

function MainAppContent() {
  const [activeSection, setActiveSection] = useState('home');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const { theme } = usePortfolio();
  const isLight = theme === 'light';

  useEffect(() => {
    const sectionIds = ['home', 'about', 'skills', 'projects', 'contact'];

    const observerOptions = {
      root: null,
      rootMargin: '-35% 0px -55% 0px',
      threshold: 0,
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          setActiveSection(entry.target.id);
        }
      });
    }, observerOptions);

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={`relative min-h-screen font-sans overflow-x-clip transition-colors duration-300 ${
        isLight
          ? 'bg-white text-slate-900 selection:bg-cyan-500/20 selection:text-slate-900'
          : 'bg-[#07070a] text-white selection:bg-cyan-500/30 selection:text-white'
      }`}
    >
      {/* Background Interactive Google AI Studio Style Grid Canvas */}
      <AIStudioGrid />

      {/* Glassmorphic Navbar */}
      <Navbar activeSection={activeSection} onOpenSettings={() => setIsSettingsOpen(true)} />

      {/* App Content wrapper — all sections rendered eagerly so nothing lags or hides on mobile scroll */}
      <main className="relative z-10">
        <Hero />
        <AboutSkills />
        <Projects />
        <Contact />
      </main>

      {/* Cybernetic Footer */}
      <Footer />

      {/* Settings / Admin Management Modal (lazy-loaded on demand) */}
      {isSettingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <PortfolioProvider>
      <SmoothScrollProvider>
        <MainAppContent />
      </SmoothScrollProvider>
    </PortfolioProvider>
  );
}
