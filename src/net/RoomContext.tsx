/**
 * RoomContext — owns the active room lifecycle: create/join/leave,
 * the live Firestore subscription, reconnect on app relaunch, and
 * dispatching engine moves. UI reads `room` + `myId` and renders.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GameState } from '../engine/types';
import { decideBot } from '../ai';
import { AnyGame, AnyMove, GAMES, GameKind, isSH, kindOfGame } from '../games';
import { decideSHBot } from '../sh/ai';
import { t } from '../i18n';
import {
  ChatMsg,
  Room,
  commitMove,
  createRoom,
  getActiveRoom,
  getInstallId,
  joinRoom,
  leaveRoom,
  playAgain,
  saveActiveRoom,
  sendChat as sendChatRemote,
  setTimer as setTimerRemote,
  startGame,
  watchRoom,
  CHAT_CAP,
} from './rooms';
import { getSettings } from '../settings';

export const LOCAL_CODE = 'BOTS';

interface RoomState {
  myId: string | null;
  code: string | null;
  room: Room | null;
  /** True when playing offline against bots (no network involved). */
  isLocal: boolean;
  /** True while restoring a previous session or joining. */
  busy: boolean;
  create: (name: string, kind?: GameKind) => Promise<void>;
  join: (code: string, name: string) => Promise<void>;
  /** Start an offline game against `bots` AI opponents. */
  playLocal: (name: string, bots: number, kind?: GameKind) => void;
  start: () => Promise<void>;
  move: (m: AnyMove) => Promise<string | null>;
  sendChat: (msg: Omit<ChatMsg, 'u' | 'ts'>) => Promise<void>;
  /** Host: per-decision timer for the next game (0 / 30 / 60 seconds). */
  setTimer: (timerSec: number) => Promise<void>;
  leave: () => Promise<void>;
  again: () => Promise<void>;
}

const RoomContext = createContext<RoomState>({
  myId: null,
  code: null,
  room: null,
  isLocal: false,
  busy: false,
  create: async () => {},
  join: async () => {},
  playLocal: () => {},
  start: async () => {},
  move: async () => null,
  sendChat: async () => {},
  setTimer: async () => {},
  leave: async () => {},
  again: async () => {},
});

/** Emoji palette bots draw from when they feel chatty. */
const BOT_EMOTES = ['😏', '😂', '🤔', '😱', '🔥', '💀', '👑'];
import { PERSONAS, personaFor } from '../personas';

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const [myId, setMyId] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [busy, setBusy] = useState(true);
  const [localGame, setLocalGame] = useState<AnyGame | null>(null);
  const [localChat, setLocalChat] = useState<ChatMsg[]>([]);
  const unsubRef = useRef<(() => void) | null>(null);
  const botTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const attach = useCallback((roomCode: string) => {
    unsubRef.current?.();
    setCode(roomCode);
    unsubRef.current = watchRoom(roomCode, (r) => {
      setRoom(r);
      if (r === null) {
        // Room deleted (host left the lobby / cleanup)
        setCode(null);
        saveActiveRoom(null).catch(() => {});
      }
    });
  }, []);

  const detach = useCallback(() => {
    unsubRef.current?.();
    unsubRef.current = null;
    setCode(null);
    setRoom(null);
  }, []);

  // Restore identity + previous session on launch
  useEffect(() => {
    (async () => {
      try {
        const id = await getInstallId();
        setMyId(id);
        const saved = await getActiveRoom();
        if (saved) attach(saved);
      } finally {
        setBusy(false);
      }
    })();
    return () => unsubRef.current?.();
  }, [attach]);

  /* ----- offline vs bots ----- */

  const isLocal = localGame !== null;

  // Bot driver: after every state change, let the next bot who owes a
  // move act, with a small delay so the table reads naturally.
  useEffect(() => {
    if (!localGame || !myId || localGame.phase === 'game_over') return;
    const decide = (g: AnyGame, id: string): AnyMove | null =>
      isSH(g) ? decideSHBot(g, id) : decideBot(g as GameState, id);
    const botId = localGame.players
      .map((p) => p.id)
      .find((id) => id !== myId && decide(localGame, id) !== null);
    if (!botId) return;
    // Humans don't move instantly: quick for passes and ballots, slower
    // when the bot is "thinking" about its own turn.
    let delay: number;
    if (isSH(localGame)) {
      delay =
        localGame.phase === 'vote'
          ? 450 + Math.random() * 700
          : localGame.phase === 'nominate' || localGame.phase === 'power'
            ? 2400 + Math.random() * 1800
            : 1500 + Math.random() * 1200;
    } else {
      const isBotTurn =
        localGame.players[localGame.turn]?.id === botId && localGame.phase === 'action';
      delay = isBotTurn ? 3200 + Math.random() * 2800 : 1600 + Math.random() * 1600;
    }
    botTimer.current = setTimeout(() => {
      setLocalGame((g) => {
        if (!g || g.phase === 'game_over') return g;
        const m = decide(g, botId);
        if (!m) return { ...g }; // retrigger — another bot may owe a move
        const r = GAMES[kindOfGame(g)].apply(g, botId, m);
        if (!r.error && !isSH(g) && Math.random() < 0.2) {
          // Bots have feelings too — an occasional emote after acting.
          const bot = g.players.find((p) => p.id === botId);
          if (bot) {
            const emote = BOT_EMOTES[Math.floor(Math.random() * BOT_EMOTES.length)];
            setTimeout(() => {
              setLocalChat((c) =>
                [...c, {
                  u: botId,
                  n: bot.name,
                  a: personaFor(botId)?.avatar,
                  k: 'emote' as const,
                  v: emote,
                  ts: Date.now(),
                }].slice(-CHAT_CAP),
              );
            }, 500);
          }
        }
        return r.error ? { ...g } : r.state;
      });
    }, delay);
    return () => {
      if (botTimer.current) clearTimeout(botTimer.current);
    };
  }, [localGame, myId]);

  const playLocal = useCallback(
    (name: string, bots: number, kind: GameKind = 'coup') => {
      if (!myId) return;
      const def = GAMES[kind];
      const n = Math.max(def.minBots, Math.min(def.maxBots, bots));
      const roster = [
        { id: myId, name, avatar: getSettings().avatar },
        ...PERSONAS.slice(0, n).map((persona) => ({
          id: persona.id,
          name: t(persona.nameKey),
          avatar: persona.avatar,
        })),
      ];
      detach();
      setLocalChat([]);
      setLocalGame(def.newGame(roster, getSettings().turnTimer));
    },
    [myId, detach],
  );

  /* ----- shared API (routes to local or Firestore) ----- */

  const create = useCallback(
    async (name: string, kind: GameKind = 'coup') => {
      setBusy(true);
      try {
        const newCode = await createRoom(name, getSettings().avatar, kind);
        attach(newCode);
      } finally {
        setBusy(false);
      }
    },
    [attach],
  );

  const join = useCallback(
    async (joinCode: string, name: string) => {
      setBusy(true);
      try {
        await joinRoom(joinCode, name, getSettings().avatar);
        attach(joinCode);
      } finally {
        setBusy(false);
      }
    },
    [attach],
  );

  const start = useCallback(async () => {
    if (code) await startGame(code);
  }, [code]);

  const move = useCallback(
    async (m: AnyMove) => {
      if (localGame && myId) {
        const r = GAMES[kindOfGame(localGame)].apply(localGame, myId, m);
        if (!r.error) setLocalGame(r.state);
        return r.error ?? null;
      }
      if (!code) return 'no room';
      return commitMove(code, m);
    },
    [code, localGame, myId],
  );

  const sendChat = useCallback(
    async (msg: Omit<ChatMsg, 'u' | 'ts'>) => {
      if (localGame && myId) {
        setLocalChat((c) => [...c, { ...msg, u: myId, ts: Date.now() }].slice(-CHAT_CAP));
        return;
      }
      if (code) await sendChatRemote(code, msg).catch(() => {});
    },
    [code, localGame, myId],
  );

  const setTimer = useCallback(
    async (timerSec: number) => {
      if (code) await setTimerRemote(code, timerSec).catch(() => {});
    },
    [code],
  );

  const leave = useCallback(async () => {
    if (localGame) {
      if (botTimer.current) clearTimeout(botTimer.current);
      setLocalGame(null);
      setLocalChat([]);
      return;
    }
    const c = code;
    detach();
    if (c) await leaveRoom(c).catch(() => {});
  }, [code, detach, localGame]);

  const again = useCallback(async () => {
    if (localGame && myId) {
      const roster = localGame.players.map((p) => ({ id: p.id, name: p.name }));
      setLocalGame(GAMES[kindOfGame(localGame)].newGame(roster, localGame.timerSec));
      return;
    }
    if (code) await playAgain(code);
  }, [code, localGame, myId]);

  // A local game is presented through the same Room shape the UI knows.
  const effectiveRoom: Room | null = useMemo(() => {
    if (localGame && myId) {
      return {
        code: LOCAL_CODE,
        kind: kindOfGame(localGame),
        hostId: myId,
        status: 'playing' as const,
        roster: localGame.players.map((p) => ({
          id: p.id,
          name: p.name,
          avatar: p.id === myId ? getSettings().avatar : personaFor(p.id)?.avatar,
        })),
        chat: localChat,
        timerSec: localGame.timerSec,
        game: localGame,
      };
    }
    return room;
  }, [localGame, localChat, myId, room]);

  const value = useMemo(
    () => ({
      myId,
      code: isLocal ? LOCAL_CODE : code,
      room: effectiveRoom,
      isLocal,
      busy,
      create,
      join,
      playLocal,
      start,
      move,
      sendChat,
      setTimer,
      leave,
      again,
    }),
    [
      myId,
      code,
      effectiveRoom,
      isLocal,
      busy,
      create,
      join,
      playLocal,
      start,
      move,
      sendChat,
      setTimer,
      leave,
      again,
    ],
  );

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export const useRoom = () => useContext(RoomContext);
