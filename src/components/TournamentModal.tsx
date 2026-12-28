import { Trophy, RotateCcw, ArrowRight, Home } from 'lucide-react';
import { TOURNAMENT_ROUNDS } from '../game/catalog';
import { TeamSide, TournamentState } from '../game/types';

interface TournamentModalProps {
  open: boolean;
  isTournament: boolean;
  winner: TeamSide | null;
  blueScore: number;
  redScore: number;
  tournament: TournamentState | null;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export function TournamentModal({
  open,
  isTournament,
  winner,
  blueScore,
  redScore,
  tournament,
  onNextRound,
  onPlayAgain,
  onBackToLobby,
}: TournamentModalProps) {
  if (!open) return null;
  const playerWon = winner === 'blue';
  const currentRoundName =
    tournament && TOURNAMENT_ROUNDS[tournament.currentRoundIndex]
      ? TOURNAMENT_ROUNDS[tournament.currentRoundIndex]
      : 'Oitavas de Final';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 10, 19, 0.84)' }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#101827] text-slate-100 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
              {tournament?.champion
                ? 'CAMPEÃO DO TORNEIO!'
                : playerWon
                  ? 'VITÓRIA!'
                  : 'FIM DE PARTIDA'}
            </h2>
            <p className="text-xs text-slate-400">
              {isTournament
                ? tournament?.champion
                  ? 'Você venceu todas as fases do mata-mata!'
                  : tournament?.eliminated
                    ? 'Eliminado do torneio.'
                    : `Próxima fase: ${currentRoundName}`
                : 'Amistoso encerrado'}
            </p>
          </div>
          <Trophy
            className={`w-9 h-9 ${
              playerWon || tournament?.champion ? 'text-amber-400' : 'text-slate-500'
            }`}
          />
        </div>

        {/* Exact final scoreboard */}
        <div className="px-5 py-5 flex items-center justify-center gap-6 bg-slate-900/70">
          <div className="text-center">
            <div className="text-xs font-semibold text-blue-400">Seu Time</div>
            <div className="font-display text-5xl font-extrabold tabular-nums text-white">
              {blueScore}
            </div>
          </div>
          <div className="font-display text-2xl text-slate-500">×</div>
          <div className="text-center">
            <div className="text-xs font-semibold text-red-400">Adversário</div>
            <div className="font-display text-5xl font-extrabold tabular-nums text-white">
              {redScore}
            </div>
          </div>
        </div>

        {/* Tournament bracket summary */}
        {isTournament && tournament && (
          <div className="px-5 py-4 max-h-52 overflow-y-auto custom-scroll space-y-3 border-t border-slate-800">
            <div className="grid grid-cols-4 gap-1.5">
              {TOURNAMENT_ROUNDS.map((rName, idx) => {
                const isDone = idx < tournament.currentRoundIndex || Boolean(tournament.champion);
                const isCurr = idx === tournament.currentRoundIndex && !tournament.champion && !tournament.eliminated;
                return (
                  <div
                    key={rName}
                    className={`rounded-lg px-2 py-2 text-center border text-[11px] font-semibold ${
                      isCurr
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : isDone
                          ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
                          : 'bg-slate-800/70 border-slate-700 text-slate-400'
                    }`}
                  >
                    {rName.replace(' de Final', '')}
                  </div>
                );
              })}
            </div>

            {tournament.rounds[Math.min(tournament.currentRoundIndex, 3)] && (
              <div className="space-y-1.5">
                {tournament.rounds[Math.min(tournament.currentRoundIndex, 3)].slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between text-xs px-3 py-1.5 rounded-lg border ${
                      m.isPlayerMatch
                        ? 'bg-blue-950/50 border-blue-500/60 text-white'
                        : 'bg-slate-800/60 border-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="truncate max-w-[40%]">{m.teamA}</span>
                    <span className="tabular-nums text-slate-400 font-semibold">
                      {m.scoreA !== null ? `${m.scoreA} - ${m.scoreB}` : 'vs'}
                    </span>
                    <span className="truncate max-w-[40%] text-right">{m.teamB}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="p-4 border-t border-slate-800 flex flex-wrap gap-2.5">
          {isTournament && tournament && !tournament.eliminated && !tournament.champion ? (
            <button
              onClick={onNextRound}
              className="flex-1 min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
            >
              <span>Jogar {currentRoundName}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onPlayAgain}
              className="flex-1 min-h-[48px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isTournament ? 'Novo Torneio' : 'Jogar Novamente'}</span>
            </button>
          )}
          <button
            onClick={onBackToLobby}
            className="min-h-[48px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4" />
            <span>Lobby</span>
          </button>
        </div>
      </div>
    </div>
  );
}
