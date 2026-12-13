import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, FlaskConical } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { navButtonClass } from '@/components/ui/button-styles';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f6f9fc]">
      <div className="container flex h-[68px] items-center justify-between">
        <Link to="/"><Logo /></Link>
        <Link to="/" className="text-[12px] font-semibold text-navy-500 hover:text-navy-900">Back to home</Link>
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-white text-brand-600 shadow-card ring-1 ring-navy-100">
            <Compass className="h-8 w-8" />
          </div>
          <p className="font-display text-6xl font-extrabold tracking-tight text-navy-200">404</p>
          <h1 className="mt-2 text-xl font-bold text-navy-950">This page could not be found</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-navy-500">
            The link may be outdated, or the page may have moved. Try the test catalogue or return to your dashboard.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            <Link to="/" className={navButtonClass('primary')}>
              <ArrowLeft className="h-4 w-4" /> Back to home
            </Link>
            <Link to="/tests" className={navButtonClass('outline')}>
              <FlaskConical className="h-4 w-4" /> Test catalogue
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
