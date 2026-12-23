# 《点兵破城》背景音乐制作记录

2026-12-22 为本项目重新编写两首纯器乐循环曲。曲谱、节奏、乐器合成与混音均保存在 [compose-bgm.mjs](../../scripts/compose-bgm.mjs)。这份记录仅覆盖下列两首背景音乐。

| 文件 | 曲名 | 编排 | 综合响度 | 真峰值 |
| --- | --- | --- | --- | --- |
| [bgm_camp.mp3](bgm_camp.mp3) | 暮旗入营 | 80 BPM，4/4 拍，16 小节。拨弦与箫音交替，远处有低鼓 | −19.2 LUFS | −3.7 dBTP |
| [bgm_battle.mp3](bgm_battle.mp3) | 列阵破关 | 120 BPM，4/4 拍，24 小节。号角再现首页主题，鼓组与短弓弦乐推进 | −19.3 LUFS | −3.8 dBTP |

## 来源与复现

配乐由 AI 辅助创作。乐谱用音高、拍点和时值表示。乐器声由振荡器、谐波、包络和固定种子的噪声生成，叠加离线混响，尾音循环回接。制作过程没有导入旧配乐、第三方录音、采样包、现成旋律文件或外部音色库。FFmpeg 仅负责将合成的音频编码为 MP3。代码中的 MIDI 音高数字用于换算频率。

从项目根目录运行下列命令，在独立目录复现并比较音频。发布文件由 Node.js 26.11.1 和 FFmpeg 9.0.2 的 libmp3lame 编码器生成。不同版本编码器的字节输出可能不同。常规构建直接复制已生成的 MP3，无需安装音频工具。

```sh
node scripts/compose-bgm.mjs .tmp/bgm-audit
cmp assets/audio/bgm_camp.mp3 .tmp/bgm-audit/bgm_camp.mp3
cmp assets/audio/bgm_battle.mp3 .tmp/bgm-audit/bgm_battle.mp3
```

两首均为 32 kHz 单声道、64 kbps，各 384,860 字节，解码长度 1,536,000 个采样点（48 秒）。首发文件 SHA-256 如下。

```text
495e30bc0e3ef0251305e97acfabff3f6ec28c6e36d04f955fa1238e186c2bd3  bgm_camp.mp3
cdeb4cd54bd56b03e43e7f1be3440480ff6c74f3227dc81fe4a79810569d97fe  bgm_battle.mp3
```
