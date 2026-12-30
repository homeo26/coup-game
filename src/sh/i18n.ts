/**
 * Secret Hitler strings, English + Arabic. Log keys match what the engine
 * writes (src/sh/engine.ts); `formatSHLog` turns an entry into a line.
 */
import { getLang } from '../i18n';
import { LogEntry } from './types';

const dict = {
  shName: { en: 'Secret Hitler', ar: 'هتلر السري' },

  // Roles, parties, offices
  roleLiberal: { en: 'Liberal', ar: 'ليبرالي' },
  roleFascist: { en: 'Fascist', ar: 'فاشي' },
  roleHitler: { en: 'Hitler', ar: 'هتلر' },
  liberals: { en: 'Liberals', ar: 'الليبراليون' },
  fascists: { en: 'Fascists', ar: 'الفاشيون' },
  partyLine: { en: 'Party: {party}', ar: 'الحزب: {party}' },
  president: { en: 'President', ar: 'الرئيس' },
  chancellor: { en: 'Chancellor', ar: 'المستشار' },
  candidate: { en: 'Candidate', ar: 'مرشّح' },
  executed: { en: 'Executed', ar: 'أُعدم' },
  leftGame: { en: 'Left', ar: 'غادر' },
  you: { en: 'You', ar: 'أنت' },
  ja: { en: 'Ja!', ar: 'نعم!' },
  nein: { en: 'Nein!', ar: 'لا!' },
  policyCardLiberal: { en: 'LIBERAL', ar: 'ليبرالي' },
  policyCardFascist: { en: 'FASCIST', ar: 'فاشي' },

  // Header and board
  history: { en: 'History', ar: 'سجل اللعبة' },
  close: { en: 'Close', ar: 'إغلاق' },
  drawPile: { en: 'Draw pile', ar: 'كومة السحب' },
  trackLiberal: { en: 'Liberal policies', ar: 'القوانين الليبرالية' },
  trackFascist: { en: 'Fascist policies', ar: 'القوانين الفاشية' },
  electionTracker: { en: 'Election tracker', ar: 'عدّاد الانتخابات' },
  discardPile: { en: 'Discarded {n}', ar: 'المُهمَلة {n}' },
  hitlerZone: { en: 'Hitler as Chancellor wins', ar: 'هتلر مستشارًا يعني فوز الفاشيين' },
  vetoMark: { en: 'Veto', ar: 'فيتو' },
  powerInvestigate: { en: 'Investigate', ar: 'تحقيق' },
  powerSpecial: { en: 'Special election', ar: 'انتخاب خاص' },
  powerPeek: { en: 'Policy peek', ar: 'كشف القوانين' },
  powerExecute: { en: 'Execution', ar: 'إعدام' },

  // Nomination
  nominateTitle: { en: 'Nominate a Chancellor', ar: 'رشّح مستشارًا' },
  nominateConfirm: { en: 'Nominate {name}', ar: 'رشّح {name}' },
  pickPlayer: { en: 'Pick a player', ar: 'اختر لاعبًا' },
  termLimited: { en: 'Term-limited: {names}', ar: 'ممنوع بحكم الولاية: {names}' },

  // Vote
  voteTitle: { en: 'Vote on this government', ar: 'صوّت على هذه الحكومة' },
  castVote: { en: 'Vote {vote}', ar: 'صوّت {vote}' },
  pickBallot: { en: 'Pick a ballot', ar: 'اختر ورقتك' },
  votedCount: { en: '{x} of {y} voted', ar: 'صوّت {x} من {y}' },
  youVoted: { en: 'Your vote: {vote}', ar: 'صوتك: {vote}' },
  votesHidden: {
    en: 'Votes are shown once everyone has voted',
    ar: 'تظهر الأصوات بعد أن يصوّت الجميع',
  },
  youAreOut: { en: 'You are out of the game: watch the table', ar: 'خرجت من اللعبة: تابع الطاولة' },

  // Legislative session
  discardTitle: { en: 'Discard one policy', ar: 'تخلَّص من قانون واحد' },
  discardHint: {
    en: 'The other two go to the Chancellor',
    ar: 'القانونان الآخران يذهبان إلى المستشار',
  },
  discardConfirm: { en: 'Discard it', ar: 'تخلَّص منه' },
  enactTitle: { en: 'Enact one policy', ar: 'أقِرّ قانونًا واحدًا' },
  enactHint: { en: 'The other one is discarded', ar: 'الآخر يُهمَل' },
  enactConfirm: { en: 'Enact it', ar: 'أقِرّه' },
  pickCard: { en: 'Pick a card', ar: 'اختر بطاقة' },
  vetoPropose: { en: 'Propose a veto', ar: 'اقترح الفيتو' },
  vetoRefusedNote: { en: 'The veto was refused: enact one', ar: 'رُفض الفيتو: أقِرّ أحدهما' },
  vetoAskTitle: { en: '{c} proposes a veto', ar: '{c} يقترح الفيتو' },
  vetoAskBody: {
    en: 'Accepting discards both policies and moves the election tracker.',
    ar: 'القبول يُهمل القانونين ويحرّك عدّاد الانتخابات.',
  },
  vetoAccept: { en: 'Accept the veto', ar: 'اقبل الفيتو' },
  vetoRefuse: { en: 'Refuse', ar: 'ارفض' },

  // Powers
  investigateTitle: { en: "Investigate a player's party", ar: 'تحقّق من حزب أحد اللاعبين' },
  investigateConfirm: { en: 'Investigate {name}', ar: 'تحقّق من {name}' },
  specialTitle: { en: 'Choose the next President', ar: 'اختر الرئيس التالي' },
  specialConfirm: { en: 'Make {name} President', ar: 'اجعل {name} رئيسًا' },
  executeTitle: { en: 'Execute a player', ar: 'أعدِم لاعبًا' },
  executeHint: { en: 'Execute Hitler and the liberals win', ar: 'إن أعدمت هتلر يفوز الليبراليون' },
  executeConfirm: { en: 'Execute {name}', ar: 'أعدِم {name}' },
  peekTitle: { en: 'The top three policies', ar: 'أعلى ثلاثة قوانين في الكومة' },
  peekHint: {
    en: 'Only you see these. Card 1 is drawn first.',
    ar: 'لا يراها غيرك. البطاقة 1 تُسحب أولًا.',
  },
  done: { en: 'Done', ar: 'تم' },

  // Waiting lines
  waitNominate: { en: '{p} is choosing a Chancellor', ar: '{p} يختار مستشارًا' },
  waitVote: { en: 'Waiting for the votes', ar: 'بانتظار الأصوات' },
  waitDiscard: { en: 'President {p} is discarding a policy', ar: 'الرئيس {p} يتخلّص من قانون' },
  waitEnact: { en: 'Chancellor {c} is enacting a policy', ar: 'المستشار {c} يُقرّ قانونًا' },
  waitVeto: { en: '{p} is deciding on the veto', ar: '{p} يقرّر بشأن الفيتو' },
  waitInvestigate: { en: '{p} is investigating a player', ar: '{p} يتحقّق من أحد اللاعبين' },
  waitSpecial: { en: '{p} is choosing the next President', ar: '{p} يختار الرئيس التالي' },
  waitPeek: {
    en: '{p} is looking at the top three policies',
    ar: '{p} يطّلع على أعلى ثلاثة قوانين',
  },
  waitExecute: { en: '{p} is choosing who to execute', ar: '{p} يختار من سيُعدَم' },

  // Role card
  yourRole: { en: 'Your role', ar: 'دورك' },
  tapReveal: { en: 'Tap to reveal your role', ar: 'اضغط لكشف دورك' },
  keepSecret: { en: 'Keep it secret', ar: 'احتفظ به سرًّا' },
  gotIt: { en: 'Got it', ar: 'فهمت' },
  reveal: { en: 'Reveal', ar: 'اكشف' },
  goalLiberal: {
    en: 'Enact five liberal policies, or find and execute Hitler.',
    ar: 'أقِرّوا خمسة قوانين ليبرالية، أو اكشفوا هتلر وأعدموه.',
  },
  goalFascist: {
    en: 'Enact six fascist policies, or get Hitler elected Chancellor once three are down.',
    ar: 'أقِرّوا ستة قوانين فاشية، أو أوصلوا هتلر إلى منصب المستشار بعد إقرار ثلاثة.',
  },
  goalHitler: {
    en: 'Stay hidden. Win by being elected Chancellor once three fascist policies are down.',
    ar: 'ابقَ مخفيًا. تفوز إن انتُخبت مستشارًا بعد إقرار ثلاثة قوانين فاشية.',
  },
  yourTeam: { en: 'Your team', ar: 'فريقك' },
  teamUnknownHitler: {
    en: "You don't know who the fascists are, but they know you.",
    ar: 'لا تعرف من هم الفاشيون، لكنهم يعرفونك.',
  },
  teamUnknownLiberal: {
    en: "You don't know anyone's role. Watch the votes and the policies.",
    ar: 'لا تعرف دور أحد. راقب الأصوات والقوانين.',
  },
  yourInvestigations: { en: 'Your investigations', ar: 'تحقيقاتك' },
  investigationTitle: { en: 'Investigation result', ar: 'نتيجة التحقيق' },
  investigationNote: {
    en: 'Only you see this. Hitler shows as fascist.',
    ar: 'لا يراها غيرك. هتلر يظهر فاشيًا.',
  },

  // Game over
  liberalsWin: { en: 'Liberals win!', ar: 'فاز الليبراليون!' },
  fascistsWin: { en: 'Fascists win!', ar: 'فاز الفاشيون!' },
  yourTeamWon: { en: 'Your team won', ar: 'فاز فريقك' },
  yourTeamLost: { en: 'Your team lost', ar: 'خسر فريقك' },
  reasonLiberalPolicies: {
    en: 'Five liberal policies were enacted.',
    ar: 'أُقِرّت خمسة قوانين ليبرالية.',
  },
  reasonFascistPolicies: {
    en: 'Six fascist policies were enacted.',
    ar: 'أُقِرّت ستة قوانين فاشية.',
  },
  reasonHitlerElected: { en: 'Hitler was elected Chancellor.', ar: 'انتُخب هتلر مستشارًا.' },
  reasonHitlerExecuted: { en: 'Hitler was executed.', ar: 'أُعدم هتلر.' },
  reasonHitlerLeft: { en: 'Hitler left the game.', ar: 'غادر هتلر اللعبة.' },
  everyoneRole: { en: 'Everyone’s role', ar: 'أدوار الجميع' },

  // Leaving
  leaveBodyLocal: {
    en: 'This game against the bots will end.',
    ar: 'ستنتهي هذه اللعبة ضد الروبوتات.',
  },
  leaveBodyOnline: {
    en: 'You leave the table for good. If you are Hitler, the liberals win.',
    ar: 'ستغادر الطاولة نهائيًا. إن كنت هتلر يفوز الليبراليون.',
  },

  // Log (keys written by the engine). {policy} differs by sentence in Arabic.
  shLogNominate: { en: '{p} nominated {c} for Chancellor', ar: '{p} رشّح {c} لمنصب المستشار' },
  shLogElected: {
    en: '{p} and {c} were elected ({ja} Ja!, {nein} Nein!)',
    ar: 'انتُخب {p} و{c} ({ja} نعم، {nein} لا)',
  },
  shLogFailed: {
    en: 'The {p} and {c} government was voted down ({ja} Ja!, {nein} Nein!)',
    ar: 'رُفضت حكومة {p} و{c} ({ja} نعم، {nein} لا)',
  },
  shLogChaos: {
    en: 'Chaos! A {policy} policy was enacted from the top of the deck',
    ar: 'فوضى! أُقِرّ قانون {policy} من أعلى الكومة',
  },
  shLogEnacted: {
    en: '{p} and {c} enacted a {policy} policy',
    ar: 'أقرّ {p} و{c} قانونًا {policy}',
  },
  shLogVetoAsked: { en: 'Chancellor {c} proposed a veto', ar: 'المستشار {c} اقترح الفيتو' },
  shLogVetoRefused: { en: 'President {p} refused the veto', ar: 'الرئيس {p} رفض الفيتو' },
  shLogVetoAccepted: {
    en: 'President {p} accepted the veto: both policies were discarded',
    ar: 'الرئيس {p} قبل الفيتو: أُهمل القانونان',
  },
  shLogInvestigated: { en: '{p} investigated {t}', ar: '{p} تحقّق من حزب {t}' },
  shLogSpecial: {
    en: '{p} called a special election: {t} is President',
    ar: '{p} دعا إلى انتخاب خاص: {t} هو الرئيس',
  },
  shLogPeek: { en: '{p} looked at the top three policies', ar: '{p} اطّلع على أعلى ثلاثة قوانين' },
  shLogExecuted: { en: '{p} executed {t}', ar: '{p} أعدم {t}' },
  shLogReshuffle: {
    en: 'The discarded policies were shuffled into the deck',
    ar: 'خُلطت القوانين المُهمَلة في الكومة',
  },
  shLogLiberalsWin: { en: 'The liberals win', ar: 'فاز الليبراليون' },
  shLogFascistsWin: { en: 'The fascists win', ar: 'فاز الفاشيون' },
  shLogForfeit: { en: '{a} left the game', ar: '{a} غادر اللعبة' },
  shLogTimeout: {
    en: 'Time ran out: the move was made for them',
    ar: 'انتهى الوقت: نُفّذت الخطوة تلقائيًا',
  },
  // {policy} forms: after "a ... policy" (EN), accusative / nominative adjective (AR)
  logPolicyLiberalAcc: { en: 'liberal', ar: 'ليبراليًا' },
  logPolicyFascistAcc: { en: 'fascist', ar: 'فاشيًا' },
  logPolicyLiberalNom: { en: 'liberal', ar: 'ليبرالي' },
  logPolicyFascistNom: { en: 'fascist', ar: 'فاشي' },

  // Rules (SHRules)
  rulesIntro: {
    en:
      'A game of hidden roles for 5 to 10 players. Everyone is secretly a liberal or a fascist, and one fascist is Hitler. The liberals are the majority but don’t know who anyone is; the fascists know each other and try to stay hidden.',
    ar:
      'لعبة أدوار خفية من 5 إلى 10 لاعبين. كل لاعب ليبرالي أو فاشي في السر، وأحد الفاشيين هو هتلر. الليبراليون هم الأغلبية لكنهم لا يعرفون أحدًا، أما الفاشيون فيعرف بعضهم بعضًا ويحاولون البقاء مخفيين.',
  },
  rulesGoalTitle: { en: 'How to win', ar: 'كيف تفوز' },
  rulesGoalText: {
    en:
      'Liberals win by enacting five liberal policies or by executing Hitler. Fascists win by enacting six fascist policies, or by getting Hitler elected Chancellor once three fascist policies are on the board.',
    ar:
      'يفوز الليبراليون بإقرار خمسة قوانين ليبرالية أو بإعدام هتلر. ويفوز الفاشيون بإقرار ستة قوانين فاشية، أو بانتخاب هتلر مستشارًا بعد وجود ثلاثة قوانين فاشية على اللوحة.',
  },
  rulesSetupTitle: { en: 'Setup by player count', ar: 'التوزيع حسب عدد اللاعبين' },
  rulesSetupText: {
    en:
      'The fascists know each other and know Hitler. With 5 or 6 players Hitler also knows the fascist; with 7 or more, Hitler doesn’t know who they are. The deck holds 6 liberal and 11 fascist policies.',
    ar:
      'يعرف الفاشيون بعضهم ويعرفون هتلر. مع 5 أو 6 لاعبين يعرف هتلر الفاشي أيضًا؛ ومع 7 فأكثر لا يعرف هتلر من هم. تضم الكومة 6 قوانين ليبرالية و11 قانونًا فاشيًا.',
  },
  rulesPlayers: { en: 'Players', ar: 'اللاعبون' },
  rulesRoundTitle: { en: 'A round', ar: 'الجولة' },
  rulesRoundText: {
    en:
      'The presidency moves one seat each round. The President nominates a Chancellor, everyone votes on that pair, and if they are elected the two of them pass one policy together.',
    ar:
      'تنتقل الرئاسة مقعدًا واحدًا كل جولة. يرشّح الرئيس مستشارًا، ويصوّت الجميع على هذا الثنائي، وإن انتُخبا يُقرّان معًا قانونًا واحدًا.',
  },
  rulesElectionTitle: { en: 'Election', ar: 'الانتخاب' },
  rulesElectionText: {
    en:
      'Every living player votes Ja! or Nein!, and the votes are revealed together. More Ja! than half elects the government; a tie fails. If Hitler is elected Chancellor with three or more fascist policies down, the fascists win on the spot.',
    ar:
      'يصوّت كل لاعب حيّ بنعم أو لا، وتُكشف الأصوات معًا. أكثر من نصف الأصوات بنعم ينتخب الحكومة، والتعادل يُسقطها. إن انتُخب هتلر مستشارًا مع وجود ثلاثة قوانين فاشية أو أكثر يفوز الفاشيون فورًا.',
  },
  rulesTermTitle: { en: 'Term limits', ar: 'حدود الولاية' },
  rulesTermText: {
    en:
      'The last elected Chancellor can’t be nominated. Neither can the last elected President, unless only five players are left alive.',
    ar:
      'لا يجوز ترشيح آخر مستشار منتخب، ولا آخر رئيس منتخب أيضًا، إلا إذا بقي خمسة لاعبين أحياء فقط.',
  },
  rulesChaosTitle: { en: 'Chaos', ar: 'الفوضى' },
  rulesChaosText: {
    en:
      'Each failed vote (or accepted veto) moves the election tracker. On the third in a row, the top policy of the deck is enacted at once: it grants no power, and the term limits are cleared.',
    ar:
      'كل تصويت فاشل (أو فيتو مقبول) يحرّك عدّاد الانتخابات. عند الثالث على التوالي يُقَرّ القانون الأعلى في الكومة فورًا: لا يمنح أي صلاحية، وتُلغى حدود الولاية.',
  },
  rulesSessionTitle: { en: 'Legislative session', ar: 'الجلسة التشريعية' },
  rulesSessionText: {
    en:
      'The President draws three policies, discards one face down and hands two to the Chancellor, who enacts one and discards the other. Neither may show the cards, but both may say anything about them, true or not. When fewer than three policies are left, the discards are shuffled back in.',
    ar:
      'يسحب الرئيس ثلاثة قوانين، ويتخلّص من واحد دون كشفه، ويسلّم اثنين للمستشار الذي يُقرّ أحدهما ويُهمل الآخر. لا يجوز لأحدهما كشف البطاقات، لكن يحق لهما قول أي شيء عنها، صدقًا أو كذبًا. عندما يبقى أقل من ثلاثة قوانين تُخلط المُهمَلة في الكومة من جديد.',
  },
  rulesPowersTitle: { en: 'Presidential powers', ar: 'صلاحيات الرئيس' },
  rulesPowersText: {
    en:
      'Some fascist policies give the President a power, which must be used before the next round. Which ones depends on the number of players:',
    ar:
      'بعض القوانين الفاشية تمنح الرئيس صلاحية يجب أن يستخدمها قبل الجولة التالية. وتختلف حسب عدد اللاعبين:',
  },
  rulesPolicyN: { en: 'Fascist policy {n}', ar: 'القانون الفاشي {n}' },
  rulesNoPower: { en: 'No power', ar: 'بلا صلاحية' },
  rulesInvestigateText: {
    en: 'See one player’s party (Hitler shows as fascist). Nobody is investigated twice.',
    ar: 'اطّلع على حزب أحد اللاعبين (هتلر يظهر فاشيًا). لا يُحقَّق مع أحد مرتين.',
  },
  rulesSpecialText: {
    en: 'Pick the next President. Afterwards the presidency goes back to its usual order.',
    ar: 'اختر الرئيس التالي. بعدها تعود الرئاسة إلى ترتيبها المعتاد.',
  },
  rulesPeekText: {
    en: 'Look at the top three policies of the deck.',
    ar: 'اطّلع على أعلى ثلاثة قوانين في الكومة.',
  },
  rulesExecuteText: {
    en: 'A player is out for good. If it is Hitler, the liberals win.',
    ar: 'يخرج اللاعب نهائيًا. إن كان هتلر يفوز الليبراليون.',
  },
  rulesVetoTitle: { en: 'Veto', ar: 'الفيتو' },
  rulesVetoText: {
    en:
      'Once five fascist policies are down, the Chancellor may propose to discard both policies. If the President agrees, both are discarded and the election tracker moves. If not, the Chancellor must enact one.',
    ar:
      'بعد إقرار خمسة قوانين فاشية يحق للمستشار اقتراح التخلّص من القانونين معًا. إن وافق الرئيس يُهمَل الاثنان ويتحرّك عدّاد الانتخابات، وإلا وجب على المستشار إقرار أحدهما.',
  },
  rulesHouseTitle: { en: 'In this app', ar: 'في هذا التطبيق' },
  rulesHouseText: {
    en:
      'A player who leaves an online game is out. If Hitler leaves, the liberals win. With the timer on, a player who runs out of time votes Nein!, refuses a veto, and has any other choice made at random.',
    ar:
      'من يغادر لعبة عبر الإنترنت يخرج منها. وإن غادر هتلر يفوز الليبراليون. عند تفعيل المؤقّت، من ينتهي وقته يُحتسب صوته لا، ويُرفض الفيتو نيابةً عنه، وتُختار بقية قراراته عشوائيًا.',
  },
  rulesCredit: {
    en: 'Secret Hitler by Goat, Wolf & Cabbage, CC BY-NC-SA 4.0 (secrethitler.com). Unofficial fan adaptation.',
    ar: 'Secret Hitler من Goat, Wolf & Cabbage، برخصة CC BY-NC-SA 4.0 ‏(secrethitler.com). نسخة غير رسمية من المعجبين.',
  },
} as const;

export type SHKey = keyof typeof dict;

export function sht(key: string, params?: Record<string, string | number>): string {
  let s: string = (dict as Record<string, { en: string; ar: string }>)[key]?.[getLang()] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** A log entry as a line, with policy names translated for the sentence they sit in. */
export function formatSHLog(e: LogEntry): string {
  const params: Record<string, string | number> = { ...(e.params ?? {}) };
  if (params.policy === 'liberal' || params.policy === 'fascist') {
    const form = e.key === 'shLogEnacted' ? 'Acc' : 'Nom';
    params.policy = sht(`logPolicy${params.policy === 'liberal' ? 'Liberal' : 'Fascist'}${form}`);
  }
  return sht(e.key, params);
}
