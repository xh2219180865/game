import {SOUND_ROOT} from '../src/platform/sound-bank.ts';
import { GAME_TITLE } from '../src/game-title.ts';
import { readGameHtml } from './game-html.mjs';
import { build, transform } from 'esbuild';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { artPaths, artDefine } from './city-art.mjs';
import { syncArt, checkWechatPackageSize, WECHAT_PACKAGE_LIMIT, WECHAT_TOTAL_LIMIT } from './wechat-package.mjs';
import { SUBPACKAGE_ART_PATHS, WECHAT_SUBPACKAGE_NAME, WECHAT_SUBPACKAGE_ROOT } from '../src/render/subpackage-art.ts';

await syncArt('dist/browser',artPaths);
await syncArt('dist/wechat',artPaths,{name:WECHAT_SUBPACKAGE_NAME,root:WECHAT_SUBPACKAGE_ROOT,paths:SUBPACKAGE_ART_PATHS});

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
  'wardrobe','wide','fromChallenges','atlasSection','openFriends','openAtlas','continueResult',
  'playAfterResult','conquestHome','reportCache','routeLabel','reportRewards','toggleResultDetails',
  'returnToConquest','showHelp','cancelLostRelay','armyBadges','toggleDeck','homeInvite','maneuverTarget',
  'drawNeutralSentry','bgmVoices','bgmStep','bgmNextAt','bgmMode','musicTick','stopMusic','stopEffects','removeBgm','emitBgm',
  'tacticCast','ladder','aiming','captionW','captionY','openLessons','atlasStages','libraryGrid',
  'preparationPresets','preparationOptions','distances','obstacles','targets','complete','finished','strength','motion',
  'backlash','frames','record','report','minimum','charged','surface','cleared','topTwo','moving','others','weight',
  'volleyDamage','axis','note','seal','goal','line','cost','slot','lastY','camp','army','hint','tags',
  'rim','base','reduced','percent','present','labels','enemy1','resume',
  'rangePath','rankSummary','lessonRows','rankSheet',
  'statusTop','ownTroops','survivors','retained','normalMs','captured','defender','drawProjectiles','drawEdges',
  'reinforcement','abandonChoice','defenderTroop','previewShift','lastUniform','clipBottom','clipTop',
  'dispatched','reserveTop','attacker','ambushed','sideCue','sideCount','unitScale','requestCode',
  'remainingMs','projectiles','targetLines','relayLines','sampleCamps','difference',
  'attackMarchAt','campId','firstRandomAvailable','heatTarget','helpScroll','inspect','lastRefund','lessonOrigin',
  'libraryFacts','loadoutCard','openWardrobe','perArmy','perSecond','primaryAction','project','refundMs',
  'reportScroll','rewardScroll','voices','burnPerSecond','burstPercent','chargePercent','combinedPercent',
  'guardReductionPercent','slowPercent','suppressed','aiDifficulty','aimRemainder','appearanceKind',
  'atlasSelection','campOwners','compareRewards','editingDeck','leaveInvitation','lessonsExpanded',
  'libraryReturnScroll','maximum','preparationScroll','profileTab','started',
  'togglePreparationLibrary','togglePreparationOptions','radius','cards','prize',
  'alternative','tease','chapter','subtitle','milestone','accent','created','settlingInterval','openingInterval',
  'strongNeutralAt','settlingUntil','openingUntil','reserveHeading','formation','anchor',
  'columns','column','starters','preferredAttackFloor','cancelLabel','thresholdReduction','mobilizeAt',
  'upgradeGap','thread','emphasized','feetOffset','buildingId','firstAt','stagger','bridges','landforms',
  'symbol','angle','recommended','lessonBase','lessonCavalry','closeHelp','acknowledgeWeeklyHonors',
  'tier2At','tier3At','campShare','campLead','troopShare','troopRatio','leaderBonus','weakPenalty','finishBonus',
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
  'setValueAtTime','disconnect','currentTime','frequency','replace','finally','connect','padStart','unshift','onended',
  'setClipboardData','createOscillator','createGain','shareAppMessage','statusBarHeight','onWindowResize','showShareMenu',
  'vibrateShort','postMessage','windowWidth','destination','split','shift','clear','test','imul','createCanvas','getContext','setTransform',
];
// Computed keys reuse the same strings in object literals and property access.
// Serialized fields keep their original spelling.
const sharedKeys=[
  'action','aiFirstAt','aiInterval','aiMinimum','archivedWeeks','atan2','banner','barracks',
  'barrage','beginner','bestWins','body','budget','bulwark','call','captureTroops','ceil',
  'changedTouches','checksum','combo','combos','completed','cooldown','createWebAudioContext','damage',
  'detail','diversion','duration','enabled','event','eventId','extraCaptureMs','failed','farming','feint',
  'field','fireHit','firstDrill','firstHighlightAt','firstRandom',
  'formalCompletedAfter','formalCompletedBefore','freeze','getLaunchOptionsSync',
  'getMenuButtonBoundingClientRect','getOpenDataContext','getSystemInfoSync','getWindowInfo','grantQuantity',
  'guardMs','highestRankPointsAfter','identifier','image','inherited',
  'initialCount','join','keys','kinds','lastEventId','lastSuccessAt','lastWeekId',
  'lastWeekWins','left','lesson','logistics','march',
  'maximumMerit','medals','merit','meritAfter','meritBefore','meritPerLayer','meritPerWin','message',
  'mobilize','onShareAppMessage','pace','parse','player','poisson',
  'primary','qualifiedTriggers','radial','rampart','random','recall','refreshed',
  'reset','resolve','reversed','river','roads','ruleRevision',
  'rulesetId','safeArea','sequence','setUserCloudStorage','settledAt','sharpshooter','short','size','splice',
  'spoils','start','startWeekId','stratagem','supplied','supply','suspend','themeId','then','toISOString',
  'toString','totalWins','trailing','tutorialLessons','upgrade','windowHeight',
  'active','aiMargin','aiVersion','best','chargeBonus',
  'date','edge','equipped','highlights','inspired',
  'maneuverMastery','maneuverVersion','maxObservedWeek','nextAiAtMs','nextEntityId','nextMatchSequence',
  'ordinarySpeedPoints','peakCamps','rankedCommitment','readyAt','returnEvent','right','roadId',
  'score','shortestOrderMs','speed','target','troop','weekBest',
  'affixIds','aiLastUpgradeAt','appliedMerit','atMs',
  'battle','blocked','bonusMerit','bottom','captureCooldownMs','card',
  'champions','charging','conquest','cooldownRefundMs','credit','daily','delayMs',
  'delete','error','exponentialRampToValueAtTime','fireWarnings','firstDragCompleted',
  'fixedChoices','flatMap','fortification','from','generation','globalCompositeOperation','height',
  'highlight','highlightCounts','indexOf','kind','layers',
  'lifetimePassives','maneuverUses','match','name','newManeuvers',
  'nextEventId','nextShotAtMs','oneCampAfterExpansion','openedStage','optedIn','orderRefunds','orders',
  'pendingWins','pixelRatio','playerFire','points',
  'qualified','rampartBlocked','rank','rankDeltaRequested','reduction','requestedMerit',
  'result','rushedAgainst','save','scale','seed','segments','settings','state','stats',
  'strategyLoadout','suppliedAgainst','syncStatus','targetChanged','tier',
  'triggered','troopType','type','unlockSnapshot','unlockedCardIds','values',
  'volleySkipReason','weeklyRecord','width','writtenAt',
  'selected','crossings','threshold','source','review','title','cardId','choiceId','acknowledged',
  'passiveMilestoneVersion','defenseCredit','realStartedAt','manualLoadout','playerDispatched',
  'rankPointsAfter','starterBonus','barrageArmies','weeklyStarterBonusClaimed','speedLimit','multiplier',
  'gameMs','feintUntil','leaderboard','passiveLevels','deadlineMs','armies',
  'independentWinner','ability','highestRankPoints','tutorial','playerRank','maneuver',
  'eliminated','firstRandomMerit','matchId','mapId','dailyAffix','amount',
  'departedAtMs','choice','bonusBudget','campaignCode','volleyCheckAtMs',
  'status','firstRandomUsedOn','position','settlementKind','factions','cosmetics','untilMs',
  'weeklyHonors','rankPointsBefore','rankDeltaApplied','unlockedPassives',
  'unlockedTitles','returning','volleyState','formalCompleted','ambushes','revision',
  'extraPassiveLevels','unlockedSkins','newCosmetics','modeId','spreadUntil',
  'qualifiedArenaWins','template','tuningVersion','version',
  'reason','engagementVersion','troops','rankPoints','weekId','passives','difficulty','specialNeutralCityId',
  'length','faction','garrison','camps','owner','targetId','remainingCount',
  'reducedMotion','durationMs','topology','mobilizeUntil','rampartUntil','strategyStats','sourceId',
  'latestResult','tutorialFirstWins','activeMatch','arrivalAtMs','resultAcknowledged',
  'awaitingFirstDispatch','lastActionSequence','hasPlayerDispatch','strategyVersion','dailyChallenge',
  'challengeCode','relayTargetId','candidateIds','maxObservedTime','recallUntil','unlockedActiveManeuvers','music',
  'summary','valid','stone','tower','grain','archery','guandu','ambush','first','protection',
  'homeId','burned','fair','casts','danger','numerator','denominator','playerSkin','comboTag'];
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
  'army-loss','terrain-plains','logistics','primary','recovery','passive','horizontal','upgrade-camp-',
  'recall','radial','volley','middle','cavalry','eliminated','relay','tower','settings','order-archive',
  'choice-reroll','farming','tutorial','terrain-desert','finished','terrain-snow','infantry','card',
  'war-table','preset','last-camp','garrison-change','silk-texture','merit-double','library','production',
  'relay-mark-','fort','fire-spread','expired','guandu','grain','home','stratagem','sharpshooter',
  'poisson','integrity','cancel-relay','active','selected','map-reroll','left','ability-','random',
  'stretch','result-home','quiet','pause','nav-mansion','nav-library','command','camp-fort-3','fx-flame',
  'deadline','invitation','forfeit','field-tent','challenges','atlas','appearance','formal','bottom',
  'friendly','backward','diversion','claimed','bulwark','arrow','wood','plain','guard','drum',
  'spoils','banner','tactical','mountain','loading','hulao','daily','cover','cooldown','compact','chibi',
  'string','boolean','fire','function','pass','object','date','spark','back','title','enemy','again','smoke',
  'ranks','sine','iron','elite','paused','refund','rock','merit','number','normal','tc-v1','changed',
  'beginner','lesson','A03-N6','archer','rookie','completed','reducedMotion','offensive','abandon-choice',
  '600 11px sans-serif','600 12px sans-serif','#FFE09A','#FFE9AA','#FFF1D4','#B99A60','#DCCCAA',
  '#FFFFFF','#FFE5A000','#CAAF7C77','#15110FEF','派兵独胜','兵法图鉴','返回布阵','策阵配置异常',
  '请选择敌方营地','夺下底部中营','对局已变化','练兵解锁顺序异常','帮助与规则','放弃奖励',
  '超过 24 小时不能续战，请确认放弃或保留待处理','并列第一','结束超时对局','记录数值超出安全范围，请恢复存档',
  '设备时间早于已记录周，请校准时间','本局进行中，结束后可更换外观。','当前微信版本不支持输入战役令',
  'px Arial, sans-serif','中转城已有续派，请先取消','受到火攻时，无法施放铁壁','700 14px sans-serif',
  '前往战前布阵','请先通关新兵演武第 1 课','同图挑战','先用火烧连营压制敌城','unit-archer','camp-barracks-3',
  '请先拖到提示的营地','并列第一，不计独胜','清除全部本地记录？','战报过程记录异常','随机首图军功异常',
  '城数与总兵力相同','公平挑战','六境皆定','保存中…','每日一图','稍后领 · 回首页','请选择己方营地','首课通关后解锁',
  'assets/props/prop_tower.png','assets/props/prop_stone.png','assets/props/prop_grain.png',
  'assets/props/prop_fire.png','assets/props/prop_wood.png','assets/props/prop_drum.png',
  '未解锁','兵势','passive-claim','volley-skipped','虎牢关','arrows','ironWall','copied',
  'Invalid passive layers','Invalid random sample','Invalid weekly assets','粘贴完整战役令',
  'contain','presets','zeroDamage','700 13px sans-serif','700 11px sans-serif','700 15px sans-serif',
  'abandoned','连船预警异常','铁壁仍在生效','继续好友挑战','关闭营地详情','关闭兵法详情','清除本地存档',
];
const names=Object.fromEntries(literals.map((value,i)=>[value,`__wxValue${i}`]));
const pooled=marked.replace(new RegExp(`"(${literals.join('|')})"(?!:)`,'g'),(_,value)=>` ${names[value]} `);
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
await writeFile('dist/wechat/game.json',JSON.stringify({deviceOrientation:'portrait',showStatusBar:false,openDataContext,subpackages:[{name:WECHAT_SUBPACKAGE_NAME,root:WECHAT_SUBPACKAGE_ROOT+'/'},{name:'audio',root:SOUND_ROOT+'/'}]},null,2)+'\n');
await writeFile('dist/wechat/project.config.json',JSON.stringify({description:`${GAME_TITLE}本地核心验证包，真实 AppID 与平台能力待验证`,projectname:'four-banners',compileType:'game',miniprogramRoot:'./',setting:{es6:false,minified:false,urlCheck:true}},null,2)+'\n');
console.log('WeChat build: dist/wechat/ (AppID and device validation pending)');
const result=await checkWechatPackageSize('dist/wechat');
console.log(`WeChat package: ${result.bytes} / ${WECHAT_PACKAGE_LIMIT} bytes main (${(result.bytes/1024/1024).toFixed(2)} MiB), ${result.totalBytes} / ${WECHAT_TOTAL_LIMIT} bytes total (${(result.totalBytes/1024/1024).toFixed(2)} MiB), ${result.files.length} files`);
