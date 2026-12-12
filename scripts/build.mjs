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
  'startScroll','aboutSection','strategyArt','pauseDetailsOpen','rankRulesOpen','aboutRulesOpen','strategySwap',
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
  'noticeBounds','notify','onThreat','openWeeklyHonors','openingCueTop','orderButton','orderY',
  'paintedChoice','paintedHome','paintedLibrary','panelText','paper','particles','point','preparationCard',
  'preparedWeek','pressTravel','preview','previousPage','recovery','region','relayCandidate','relayMarker',
  'relaySince','relayVia','replaceRandomMap','reporting','resultBadge','returnPlaque','rewardIdentity',
  'rewardPrompt','selectStrategy','settingPosition','shareResult','showCityHint','shownModal',
  'shownWeeklyHonors','strategyCarousel','strategyContent','strategyHeight','strategyRegion','syncMatch',
  'targetHalo','text','threats','toastPage','toastUntil','troopGains','upgradeButton','upgradeFace',
  'wardrobe','wide',
  // Effects, audio and presentation models
  'afterResume','available','bannerAge','boosted','burst','cancel','color','consume','createContext',
  'cursor','description','dismiss','drawSlot','drumEnds','drumTicks','emit','emphasis','entered','events',
  'failureReported','finish','focus','gains','ghosts','glow','glowContext','glowHeight','glowWidth',
  'grainAt','heatAt','initialized','label','lastAt','lastEvent','lastMs','life','muster','muted','observe',
  'observed','offsets','onFailure','outcome','pool','port','previous','priority','pulses','quickGuide',
  'releaseOscillator','resumePending','routeIndex','seen','select','shadow','sharing','shots','single',
  'smokeTick','soundPreview','spawn','stopVersion','tapCity','towerIds','travelMs','troopName','unlock',
  'victimAt','victimCount','victims',
];
// Canvas property names must stay intact on the platform object. Have esbuild
// mark static accesses, then share the original names as local string constants.
const canvasKeys=[
  'fillStyle','strokeStyle','beginPath','addColorStop','lineWidth','lineTo','globalAlpha','restore',
  'stroke','fillRect','moveTo','quadraticCurveTo','translate','createLinearGradient','closePath','setLineDash',
];
const aliases=Object.fromEntries(canvasKeys.map(key=>[key,'__wxCanvas_'+key]));
const minifyWechat={format:'iife',target:'es2020',minify:true,charset:'utf8'};
const core=await build({...minifyWechat,define:artDefine,entryPoints:['src/platform/wechat.ts'],bundle:true,write:false,
  // Internal classes have no inherited field setters. Emit assignments on ES2020
  // instead of a separate defineProperty helper call for each initialized field.
  tsconfigRaw:{compilerOptions:{useDefineForClassFields:false}},
  mangleProps:new RegExp(`^(${[...internalFields,...canvasKeys].join('|')})$`),mangleCache:aliases});
const code=core.outputFiles[0].text;
const access=/(?<!\?)\.(__wxCanvas_\w+)/g;
if(code.replace(access,'').includes('__wxCanvas_'))throw Error('Expected only direct Canvas property accesses');
const keys=canvasKeys.map(key=>`const ${aliases[key]}=${JSON.stringify(key)};`).join('');
const packed=await transform(keys+code.replace(access,'[$1]'),minifyWechat);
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
