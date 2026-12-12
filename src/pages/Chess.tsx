import { useState, useCallback, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  makeChessMove,
  makeChessAiMove,
  resignChessGame,
  offerChessDraw,
  acceptChessDraw,
  declineChessDraw,
  fetchChessGame,
  type ChessGameDto,
} from '../services/api';
import { useStockfish } from '../hooks/useStockfish';
import { subscribe, type RealtimeEvent } from '../services/centrifugoClient';
import ChessBoard from '../components/chess/ChessBoard';
import GameLobby from '../components/chess/GameLobby';
import MoveHistory from '../components/chess/MoveHistory';
import GameControls from '../components/chess/GameControls';
import GameOverDialog from '../components/chess/GameOverDialog';

/** The same game, at least as far on: more moves, or as many and updated no earlier (a draw offered, a resignation). */
function isNotOlder(incoming: ChessGameDto, game: ChessGameDto): boolean {
  if (incoming.gameUuid !== game.gameUuid) return false;
  if (incoming.moveCount !== game.moveCount) return incoming.moveCount > game.moveCount;
  return Date.parse(incoming.updatedAt) >= Date.parse(game.updatedAt);
}

export default function Chess() {
  const { uuid } = useAuth();
  const [currentGame, setCurrentGame] = useState<ChessGameDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { getBestMove } = useStockfish({
    skillLevel: currentGame?.aiDifficulty ?? 10,
    moveTimeMs: Math.min(1000 + (currentGame?.aiDifficulty ?? 10) * 200, 5000),
  });

  // Live updates for PvP games via Centrifugo + a slow REST poll fallback, on both turns: the opponent may resign or
  // offer a draw during the player's own turn as well.
  useEffect(() => {
    if (currentGame?.gameType !== 'PVP' || currentGame.status !== 'IN_PROGRESS') {
      return;
    }
    let active = true;
    // A game state from an event or a poll replaces the board only when it is this game's and no older than it: a
    // missed event sent again, or a poll that left before the player's own move, must not put an earlier board back.
    const take = (incoming: ChessGameDto) => {
      if (!active) return;
      setCurrentGame((game) => (game && isNotOlder(incoming, game) ? incoming : game));
    };

    const sub = subscribe<RealtimeEvent<ChessGameDto>>(`chess:game:${currentGame.gameUuid}`, {
      onEvent: ({ payload }) => take(payload),
    });

    // Fallback poll — slow cadence; primary path is the subscription.
    // setInterval expects a void callback; the async work is self-contained
    // (its own try/catch swallows errors), so void-invoke it.
    pollRef.current = setInterval(() => {
      void (async () => {
        try {
          const updated = await fetchChessGame(currentGame.gameUuid);
          if (
            updated.fen !== currentGame.fen ||
            updated.status !== currentGame.status ||
            updated.drawOfferedByUuid !== currentGame.drawOfferedByUuid
          ) {
            take(updated);
          }
        } catch {
          // Ignore poll errors
        }
      })();
    }, 30000);

    return () => {
      active = false;
      if (pollRef.current) clearInterval(pollRef.current);
      sub.unsubscribe();
    };
  }, [currentGame]);

  const handleMove = useCallback(
    async (move: string) => {
      if (!currentGame) return;
      setError(null);
      try {
        const updated = await makeChessMove(currentGame.gameUuid, move);
        setCurrentGame(updated);

        // For AI games: if game is still in progress and it's AI's turn, get Stockfish move
        if (
          updated.gameType === 'AI' &&
          updated.status === 'IN_PROGRESS' &&
          updated.fen.includes(' b ')
        ) {
          setAiThinking(true);
          try {
            const aiMove = await getBestMove(updated.fen);
            const afterAi = await makeChessAiMove(currentGame.gameUuid, aiMove);
            setCurrentGame(afterAi);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'AI move failed');
          } finally {
            setAiThinking(false);
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Move failed');
      }
    },
    [currentGame, getBestMove],
  );

  const handleResign = useCallback(async () => {
    if (!currentGame) return;
    try {
      const updated = await resignChessGame(currentGame.gameUuid);
      setCurrentGame(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Resign failed');
    }
  }, [currentGame]);

  const handleOfferDraw = useCallback(async () => {
    if (!currentGame) return;
    try {
      const updated = await offerChessDraw(currentGame.gameUuid);
      setCurrentGame(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Draw offer failed');
    }
  }, [currentGame]);

  const handleAcceptDraw = useCallback(async () => {
    if (!currentGame) return;
    try {
      const updated = await acceptChessDraw(currentGame.gameUuid);
      setCurrentGame(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Accept draw failed');
    }
  }, [currentGame]);

  const handleDeclineDraw = useCallback(async () => {
    if (!currentGame) return;
    try {
      const updated = await declineChessDraw(currentGame.gameUuid);
      setCurrentGame(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decline draw failed');
    }
  }, [currentGame]);

  const handleBack = useCallback(() => {
    setCurrentGame(null);
    setError(null);
  }, []);

  if (!uuid) return null;

  if (!currentGame) {
    return <GameLobby onGameSelected={setCurrentGame} />;
  }

  let turnLabel = '';
  if (currentGame.status === 'IN_PROGRESS') {
    turnLabel = currentGame.fen.includes(' w ') ? 'White to move' : 'Black to move';
  }

  return (
    <div className="chess-game-view">
      {error && <div className="chess-error">{error}</div>}

      <div className="chess-game-layout">
        <div className="chess-board-panel">
          <div className="chess-turn-indicator">{aiThinking ? 'AI is thinking...' : turnLabel}</div>
          <ChessBoard game={currentGame} uuid={uuid} onMove={handleMove} disabled={aiThinking} />
        </div>

        <div className="chess-side-panel">
          <div className="chess-game-meta">
            <span className="chess-game-type-badge">{currentGame.gameType}</span>
            {currentGame.aiDifficulty != null && (
              <span className="chess-difficulty-badge">Level {currentGame.aiDifficulty}</span>
            )}
          </div>

          <MoveHistory pgn={currentGame.pgn} />

          <GameControls
            game={currentGame}
            uuid={uuid}
            onResign={handleResign}
            onOfferDraw={handleOfferDraw}
            onAcceptDraw={handleAcceptDraw}
            onDeclineDraw={handleDeclineDraw}
            onBack={handleBack}
            disabled={aiThinking}
          />
        </div>
      </div>

      <GameOverDialog game={currentGame} uuid={uuid} onNewGame={handleBack} onBack={handleBack} />
    </div>
  );
}
