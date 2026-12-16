import {GameView} from '../src/render/game.ts';
import type {AtlasStage} from '../src/render/atlas-route.ts';

/** Layout only. No topology, progress entry or playable action for the sample. */
export class SevenStageView extends GameView {
  protected override atlasStages():AtlasStage[]{
    const real=super.atlasStages();
    const samples=['长坂坡'].map((title,i):AtlasStage=>({
      id:'sample-'+i,title,chapter:'样例 '+(i+1),status:'未解锁',art:real[i%real.length]!.art,
      tags:'布局样例',tip:'仅供选关布局测试',goal:'未开放',record:'暂无战绩',reward:'暂无奖励',
      steps:[],action:'仅供预览',run:()=>{},
    }));
    return [...real,...samples];
  }
}
