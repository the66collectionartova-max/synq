import { ArrowRight, Brain, Lock, Users } from 'lucide-react';
import { SynqLogo } from './SynqLogo';

interface WelcomeScreenProps {
  signingIn: boolean;
  error: string | null;
  onSignIn: () => void;
}

export function WelcomeScreen({ signingIn, error, onSignIn }: WelcomeScreenProps) {
  return (
    <div className="min-h-screen bg-[#07090F] text-[#F4F6FB] flex flex-col justify-between px-6 py-10 sm:py-14">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <SynqLogo variant="mark" size="sm" showWordmark />
        <span className="text-xs text-[#68738B] whitespace-nowrap">
          Second Brain · Social Sync
        </span>
      </div>

      <main className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center my-12">
        <div className="lg:col-span-7 flex flex-col items-start">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.08] text-[#F4F6FB] mb-5">
            Remember everything.
            <br />
            Coordinate effortlessly.
          </h1>
          <p className="text-base sm:text-lg text-[#9AA5BC] leading-relaxed max-w-xl mb-9">
            Drop messy voice notes, links, and half-formed ideas into your private stream. Synq
            structures them for instant recall and turns hangout notes into agreed plans without
            the group-chat spiral.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 w-full sm:w-auto">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="min-h-[48px] px-7 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] disabled:opacity-60 text-white font-medium text-sm sm:text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  Connecting Google…
                </>
              ) : (
                <>
                  Continue with Google
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {error && (
            <p className="mt-4 text-sm text-rose-400 bg-rose-950/30 border border-rose-800/40 rounded-xl px-4 py-3 max-w-lg">
              {error}
            </p>
          )}

          <div className="mt-10 pt-8 border-t border-[#1C2438] grid grid-cols-1 sm:grid-cols-3 gap-6 w-full max-w-2xl">
            <div className="flex items-start gap-3">
              <Brain className="w-4 h-4 text-[#6694FF] shrink-0 mt-1" />
              <div>
                <div className="text-sm font-medium text-[#F4F6FB]">Grounded recall</div>
                <p className="text-xs text-[#68738B] leading-relaxed mt-0.5">
                  Ask questions answered strictly from your own notes.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-[#6694FF] shrink-0 mt-1" />
              <div>
                <div className="text-sm font-medium text-[#F4F6FB]">Zero-login sync</div>
                <p className="text-xs text-[#68738B] leading-relaxed mt-0.5">
                  Share one link so friends drop availability in seconds.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-[#6694FF] shrink-0 mt-1" />
              <div>
                <div className="text-sm font-medium text-[#F4F6FB]">Private by default</div>
                <p className="text-xs text-[#68738B] leading-relaxed mt-0.5">
                  Only your account reads your saved memories.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          <div className="w-full max-w-sm rounded-3xl bg-[#0D111B] border border-[#1C2438] p-10 flex flex-col items-center">
            <SynqLogo variant="full" size="lg" />
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#68738B]">
        <span>Synq · Personal Second Brain & Social Coordinator</span>
        <span>Verified Google sign-in required for private storage</span>
      </footer>
    </div>
  );
}
