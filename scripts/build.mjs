import { GAME_TITLE } from '../src/game-title.ts';
import { readGameHtml } from './game-html.mjs';
import { build, transform } from 'esbuild';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { artPaths, artDefine } from './city-art.mjs';
import { syncArt, checkWechatPackageSize, WECHAT_PACKAGE_LIMIT } from './wechat-package.mjs';

for(const destination of ['dist/browser','dist/wechat']){
  await syncArt(destination,artPaths);
}

await mkdir('dist/browser',{recursive:true});
await build({define:artDefine,entryPoints:['src/platform/browser.ts'],outfile:'dist/browser/game.js',bundle:true,format:'esm',target:'es2022',sourcemap:true,minify:false});
await writeFile('dist/browser/index.html',await readGameHtml('index.html'));
console.log('Browser build: dist/browser/');
await mkdir('dist/wechat',{recursive:true});
// Keep the preview headroom without downsampling art. Only statically accessed,
// internal fields may be shortened. Never include storage, campaign or wx keys.
const internalFields=[
  'session','ctx','viewport','regions','gesture','paragraph','nightPanel','librarySelection','campDetailsOpen',
  'scroll','resultDetailsOpen','prepareOptionsOpen','carouselArea','selectedChoice','strategyDeck','lastCityTap',
  'startScroll','aboutSection','strategyArt','pauseDetailsOpen','rankRulesOpen','helpTab','strategySwap',
  'detailScroll','cardRulesOpen','strategyFeedback','toastText','pageStarted','manualStarted','endScroll',
  'resultFeedback','textButton','inputVersion','passiveReward','renderedContext','manualChapter','maxScroll',
  'modalScroll','settingVisuals','upgradePending','closeCardDetails','renderedArtRevision','manualChanged',
  'detailMaxScroll','strategyHeader','modalMaxScroll','fieldText','campVisual','sharingBusy','seenEffects',
  'practiceVersion','presentationVersion','restorationVersion','enteringBattle','selectedTopology','replayAfterClaim',
  'openCardDetails','passiveStart','inputContext','maneuverLock','clearInput','viewportUsable','decisiveAtmosphere',
  'updateRelayGesture','crossScreen','cityHintUntil','campAt','retreats','campName','battleCards','detailRevision',
  // Session navigation and transient state
  'acceptChallenge','acknowledge','backup','busy','cachedWeek','canContinueChallenge','cancelChallenge',
  'challenge','challengeBlocked','challengeInvitation','checkpoint','configureChallenge',
  'invitedDay','expiredInvitation','toggleFairChallenge',
  'confirmAbandonChoice','confirmForfeit','continueChallenge','dailySelected','deferredChallenge',
  'equipCosmetic','expired','finale','forfeit','formalPreview','generationCounter','hasWeeklyActivity',
  'importCampaign','inputSequence','keepChallenge','leaderboardVersion','maintenance','mapMode',
  'mapTemplate','matchDuration','nextMap','nextTopology','options','page','playedMatch','preparationCode',
  'preparationShareCode','prepare','profile','queue','randomDraw','readFailed','receiveChallenge',
  'recoveryKind','recoveryMessage','refreshLeaderboard','regularDifficulty','regularDuration','regularMode',
  'replayChallenge','reportFailure','reportLeaderboard','reportNewWeek','rerollChoice','resetting',
  'restartChallenge','returnPage','revealMapMode','rewardBusy','rewardDemo','rewardsEnabled','saveReroll',
  'savedAt','savingReroll','selectDaily','selectDifficulty','selectDuration','selectMap','selectStrategies',
  'selectedTemplate','setLeaderboardSync','startFormal','store','temporary','today','trackMaintenance',
  'transaction','watchReward','weekBoundary','weekNotice',
  // Puzzle previews and temporary runs never enter a save.
  'puzzle','puzzlePage','puzzlePreview','puzzleReport','puzzleSite','todayPuzzle','openPuzzle','startPuzzle',
  'positions','solution','opening','practice','steps','waves',
  // GameView and local UI state
  'activeAccents','activeCard','armyLabels','board','boardHeaderHeight','boardScale','box','button',
  'cachedBoundary','campBadge','campDetailCard','campRate','campSummary','campUpgradeReady','cardHintY',
  'cardSelectedAt','carouselStart','chooseStrategy','cityFeedback','clippedStrategyRows','commanderPlate',
  'commitCard','commitManeuverAt','commitUpgrade','currentViewport','dailyMap','dimOtherOrder','drag',
  'dragTarget','drawAmbushes','drawCardSheet','drawCombatAccents','drawEffects','drawLibraryCard',
  'drawMapTerrain','drawModal','drawPageHeading','effectDuration','effects','emphasizedCamp',
  'endStrategyContent','expiry','fieldScale','formalOptions','gold','guideOrigin','header','homeHeader',
  'homeNavigation','homePreparation','iconButton','ink','lastPassiveClaimId','lastPassiveStartId',
  'lastResultFeedbackId','lines','mansionHeader','manualTab','miniature','modal','modalStarted',
  'noticeBounds','notify','onThreat','openWeeklyHonors','openingCueTop','orderY',
  'paintedChoice','paintedHome','paintedLibrary','panelText','paper','particles','point','preparationCard',
  'preparedWeek','pressTravel','preview','previousPage','recovery','region','relayCandidate','relayMarker',
  'relaySince','relayVia','replaceRandomMap','reporting','resultBadge','returnPlaque','rewardIdentity',
  'rewardPrompt','selectStrategy','settingPosition','shareResult','showCityHint','shownModal',
  'strategyCarousel','strategyContent','strategyHeight','strategyRegion','syncMatch',
  'targetHalo','text','threats','toastPage','toastUntil','troopGains','upgradeButton','upgradeFace',
  'wardrobe','wide',
  // Effects, audio and presentation models
  'afterResume','context','playFeedback','available','bannerAge','boosted','burst','cancel','color','consume','createContext',
  'cursor','description','dismiss','drawSlot','drumEnds','drumTicks','emit','emphasis','entered','events',
  'failureReported','finish','focus','gains','ghosts','glow','glowContext','glowHeight','glowWidth',
  'grainAt','heatAt','initialized','label','lastAt','lastEvent','lastMs','life','muster','muted','observe',
  'observed','offsets','onFailure','outcome','pool','port','previous','priority','pulses','quickGuide',
  'releaseOscillator','resumePending','routeIndex','seen','select','shadow','sharing','shots','single',
  'smokeTick','soundPreview','spawn','stopVersion','tapCity','towerIds','travelMs','troopName','unlock',
  'victimAt','victimCount','victims',
];
// Canvas and built-in property names must stay intact on native objects. Have esbuild
// mark static accesses, then share the original names as local string constants.
const nativeKeys=[
  'includes','find','some','sort','slice','entries','forEach','round',
  'startsWith','isFinite','isSafeInteger','filter','localeCompare','stringify','isInteger','findIndex','charCodeAt','toFixed','fromEntries','prototype','hasOwnProperty',
  'fill','clip','rect','font','push','every','isArray','floor','hypot','MAX_SAFE_INTEGER','reduce',
  'textBaseline','textAlign','shadowColor','shadowBlur','fillText','measureText','strokeText','strokeRect',
  'ellipse','rotate','drawImage','lineCap','lineJoin','bezierCurveTo','createRadialGradient','shadowOffsetX','shadowOffsetY',
  'fillStyle','strokeStyle','beginPath','addColorStop','lineWidth','lineTo','globalAlpha','restore',
  'stroke','fillRect','moveTo','quadraticCurveTo','translate','createLinearGradient','closePath','setLineDash',
];
// Computed keys reuse the same strings in object literals and property access.
// Serialized fields, including puzzle scores, keep their original spelling.
const sharedKeys=[
  'action','aiFirstAt','aiInterval','aiMinimum','archivedWeeks','atan2','attackMarchAt','banner','barracks',
  'barrage','beginner','bestWins','body','budget','bulwark','call','campId','captureTroops','ceil',
  'changedTouches','checksum','combo','combos','completed','cooldown','createWebAudioContext','damage',
  'detail','diversion','duration','enabled','event','eventId','extraCaptureMs','failed','farming','feint',
  'field','fireHit','firstDrill','firstHighlightAt','firstRandom','firstRandomAvailable',
  'formalCompletedAfter','formalCompletedBefore','freeze','getLaunchOptionsSync',
  'getMenuButtonBoundingClientRect','getOpenDataContext','getSystemInfoSync','getWindowInfo','grantQuantity',
  'guardMs','heatTarget','helpScroll','highestRankPointsAfter','identifier','image','inherited',
  'initialCount','inspect','join','keys','kinds','lastEventId','lastRefund','lastSuccessAt','lastWeekId',
  'lastWeekWins','left','lesson','lessonOrigin','libraryFacts','loadoutCard','logistics','march',
  'maximumMerit','medals','merit','meritAfter','meritBefore','meritPerLayer','meritPerWin','message',
  'mobilize','onShareAppMessage','openWardrobe','pace','parse','perArmy','perSecond','player','poisson',
  'primary','primaryAction','project','qualifiedTriggers','radial','rampart','random','recall','refreshed',
  'refundMs','reportScroll','reset','resolve','reversed','rewardScroll','river','roads','ruleRevision',
  'rulesetId','safeArea','sequence','setUserCloudStorage','settledAt','sharpshooter','short','size','splice',
  'spoils','start','startWeekId','stratagem','supplied','supply','suspend','themeId','then','toISOString',
  'toString','totalWins','trailing','tutorialLessons','upgrade','voices','windowHeight',
  'active','aiMargin','aiVersion','best','burnPerSecond','burstPercent','chargeBonus','chargePercent',
  'combinedPercent','date','edge','equipped','guardReductionPercent','highlights','inspired',
  'maneuverMastery','maneuverVersion','maxObservedWeek','nextAiAtMs','nextEntityId','nextMatchSequence',
  'ordinarySpeedPoints','peakCamps','rankedCommitment','readyAt','returnEvent','right','roadId',
  'score','shortestOrderMs','slowPercent','speed','suppressed','target','troop','weekBest',
  'affixIds','aiDifficulty','aiLastUpgradeAt','aimRemainder','appearanceKind','appliedMerit','atMs',
  'atlasSelection','battle','blocked','bonusMerit','bottom','campOwners','captureCooldownMs','card',
  'champions','charging','compareRewards','conquest','cooldownRefundMs','credit','daily','delayMs',
  'delete','editingDeck','error','exponentialRampToValueAtTime','fireWarnings','firstDragCompleted',
  'fixedChoices','flatMap','fortification','from','generation','globalCompositeOperation','height',
  'highlight','highlightCounts','indexOf','kind','layers','leaveInvitation','lessonsExpanded',
  'libraryReturnScroll','lifetimePassives','maneuverUses','match','maximum','name','newManeuvers',
  'nextEventId','nextShotAtMs','oneCampAfterExpansion','openedStage','optedIn','orderRefunds','orders',
  'pendingWins','pixelRatio','playerFire','points','preparationScroll','profileTab','puzzleBest',
  'puzzleRun','qualified','rampartBlocked','rank','rankDeltaRequested','reduction','requestedMerit',
  'result','rushedAgainst','save','scale','seed','segments','settings','started','state','stats',
  'strategyLoadout','suppliedAgainst','syncStatus','targetChanged','tier','togglePreparationLibrary',
  'togglePreparationOptions','triggered','troopType','type','unlockSnapshot','unlockedCardIds','values',
  'volleySkipReason','weeklyRecord','width','writtenAt',
  'selected','crossings','threshold','source','review','radius','title','cardId','choiceId','acknowledged',
  'passiveMilestoneVersion','defenseCredit','realStartedAt','manualLoadout','playerDispatched',
  'rankPointsAfter','starterBonus','barrageArmies','weeklyStarterBonusClaimed','speedLimit','multiplier',
  'gameMs','feintUntil','leaderboard','passiveLevels','deadlineMs','armies',
  'independentWinner','ability','highestRankPoints','tutorial','playerRank','maneuver',
  'eliminated','firstRandomMerit','matchId','mapId','dailyAffix','amount',
  'denominator','departedAtMs','choice','bonusBudget','campaignCode','volleyCheckAtMs',
  'status','firstRandomUsedOn','position','settlementKind','factions','cosmetics','untilMs',
  'weeklyHonors','rankPointsBefore','rankDeltaApplied','unlockedPassives',
  'unlockedTitles','numerator','returning','volleyState','formalCompleted','ambushes','revision',
  'extraPassiveLevels','unlockedSkins','newCosmetics','modeId','spreadUntil',
  'qualifiedArenaWins','template','tuningVersion','version',
  'reason','engagementVersion','troops','rankPoints','weekId','passives','difficulty','specialNeutralCityId',
  'length','faction','garrison','camps','owner','targetId','remainingCount',
  'reducedMotion','durationMs','topology','mobilizeUntil','rampartUntil','strategyStats','sourceId',
  'latestResult','tutorialFirstWins','activeMatch','arrivalAtMs','resultAcknowledged',
  'awaitingFirstDispatch','lastActionSequence','hasPlayerDispatch','strategyVersion','dailyChallenge',
  'challengeCode','relayTargetId','candidateIds','maxObservedTime','recallUntil','unlockedActiveManeuvers'];
nativeKeys.push(...sharedKeys);
const aliases=Object.fromEntries(nativeKeys.map(key=>[key,'__wxCanvas_'+key]));
const minifyWechat={format:'iife',target:'es2020',minify:true,charset:'utf8'};
const core=await build({...minifyWechat,define:artDefine,entryPoints:['src/platform/wechat.ts'],bundle:true,write:false,
  // Internal classes have no inherited field setters. Emit assignments on ES2020
  // instead of a separate defineProperty helper call for each initialized field.
  tsconfigRaw:{compilerOptions:{useDefineForClassFields:false}},
  mangleProps:new RegExp(`^(${[...internalFields,...nativeKeys].join('|')})$`),mangleCache:aliases});
// ES2020 lowering can also put marked names in strings (e.g. ??=) or method
// declarations. Restore those verbatim. Refuse unrecognized uses of a marker.
const code=core.outputFiles[0].text
  .replace(/([,{])(__wxCanvas_\w+):/g,'$1[$2]:')
  .replace(/"__wxCanvas_(\w+)"/g,'"$1"')
  .replace(/(?<!\.)__wxCanvas_(\w+)\(/g,'$1(');
const access=/(\??)\.(__wxCanvas_\w+)/g;
if(code.replace(access,'').replace(/\[__wxCanvas_\w+\]:/g,'').includes('__wxCanvas_'))throw Error('Unexpected marked property use');
const keys=nativeKeys.map(key=>`const ${aliases[key]}=${JSON.stringify(key)};`).join('');
// Preserve optional chaining when changing a?.method() to a?.[key]().
const marked=code.replace(access,(_,optional,key)=>optional?`?.[${key}]`:`[${key}]`);
// Pool frequent literal values too. Only accept substitutions that esbuild can
// expand back to exactly the original program (e.g. never inside a template).
const literals=[
  'center','barracks','dispatch','arena-four','barrage','battle','tower-shot','prepare','pending',
  'fortification','feint','mobilize','march','upgrade','running','capture','ambush','arrival',
  'round','result','garrison-loss','right','natural','stone','rampart','supply','archery','secondary',
];
const names=Object.fromEntries(literals.map((value,i)=>[value,`__wxValue${i}`]));
const pooled=marked.replace(new RegExp(`"(${literals.join('|')})"`,'g'),(_,value)=>` ${names[value]} `);
const define=Object.fromEntries(literals.map(value=>[names[value],JSON.stringify(value)]));
const expanded=await transform(pooled,{define});
if(expanded.code!==(await transform(marked)).code)throw Error('WeChat literal pooling changed the program');
const values=literals.map(value=>`const ${names[value]}="${value}";`).join('');
const packed=await transform(keys+values+pooled,minifyWechat);
await writeFile('dist/wechat/game-core.js',packed.code);
await build({entryPoints:['src/platform/wechat-boot.ts'],outfile:'dist/wechat/game.js',bundle:true,external:['./game-core.js'],format:'cjs',target:'es2015',sourcemap:false,minify:true});
for(const file of ['game.js.map','game-core.js.map'])await rm(`dist/wechat/${file}`,{force:true});
const openDataContext='weekly-board';
await build({entryPoints:['src/platform/wechat-open-data.ts'],outfile:`dist/wechat/${openDataContext}/index.js`,bundle:true,format:'iife',target:'es2015',minify:true});
await writeFile('dist/wechat/game.json',JSON.stringify({deviceOrientation:'portrait',showStatusBar:false,openDataContext},null,2)+'\n');
await writeFile('dist/wechat/project.config.json',JSON.stringify({description:`${GAME_TITLE}本地核心验证包，真实 AppID 与平台能力待验证`,projectname:'four-banners',compileType:'game',miniprogramRoot:'./',setting:{es6:false,minified:false,urlCheck:true}},null,2)+'\n');
console.log('WeChat build: dist/wechat/ (AppID and device validation pending)');
const result=await checkWechatPackageSize('dist/wechat');
console.log(`WeChat package: ${result.bytes} / ${WECHAT_PACKAGE_LIMIT} bytes (${(result.bytes/1024/1024).toFixed(2)} MiB), ${result.files.length} files`);
