import { describe, expect, it } from 'vitest';
import { isPhraseCandidate } from './candidateRules';
import { remapCooccurrences } from './cooccurrence';
import {
  buildCooccurrences, extractCharacterCandidates, isAllowedNameExtension,
  isWeakContextNoise, type CandidateSource,
} from './extract';
import { buildAliasIndex } from './preprocess';
import { ROLE_WORDS, STOP_WORDS } from './lexicon';

describe('候选规范化回归', () => {
  it('动作短语不吞并真实短名，count 使用原文实际次数', () => {
    const text = [
      '宝玉说道：“一。”',
      '宝玉笑道：“二。”',
      '贾母从被窝里伸出手来拉著宝玉道：“我的儿。”',
      '凤姐便拉平儿笑道：“你来。”',
      '宝钗推晴雯笑道：“你去。”',
    ].join('\n');

    const candidates = extractCharacterCandidates(text);
    const names = candidates.map((candidate) => candidate.name);

    expect(names).toContain('宝玉');
    expect(names).toContain('平儿');
    expect(names).toContain('晴雯');
    expect(names).not.toContain('手来拉著宝玉');
    expect(names).not.toContain('拉平儿');
    expect(names).not.toContain('推晴雯');
    expect(candidates.find((candidate) => candidate.name === '宝玉')?.count).toBe(3);
  });

  it('说话人窗口产出的 5 字短语 来拉著宝玉 被剔除且不吞并 宝玉', () => {
    const text = [
      '宝玉说道：“一。”',
      '贾母伸出手来拉著宝玉道：“我的儿。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('宝玉');
    expect(names).not.toContain('来拉著宝玉');
    expect(names).not.toContain('手来拉著宝玉');
  });

  it('复姓 上官 不被短语规则误删，且不残留 3 字截断名', () => {
    const text = [
      '上官婉儿说道：“一。”',
      '上官婉儿笑道：“二。”',
      '太平公主说道：“婉儿，你来了。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('上官婉儿');
    expect(names).not.toContain('官婉儿');
  });

  it('不带间隔号的音译名不被短语规则误删，动作短语仍被剔除', () => {
    const text = [
      '拉尔夫说道：“一。”',
      '拉尔夫笑道：“二。”',
      '凤姐便拉平儿笑道：“你来。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('拉尔夫');
    expect(names).toContain('平儿');
    expect(names).not.toContain('拉平儿');
  });

  it('普通长名仍可吸收只在长名内部出现的短名', () => {
    const text = [
      '贾宝玉说道：“一。”',
      '贾宝玉笑道：“二。”',
      '宝玉又道：“三。”',
    ].join('\n');

    const candidates = extractCharacterCandidates(text);
    const names = candidates.map((candidate) => candidate.name);

    expect(names).toContain('贾宝玉');
    expect(names).not.toContain('宝玉');
    expect(candidates.find((candidate) => candidate.name === '贾宝玉')?.aliases).toContain('宝玉');
  });

  it('全名吸收姓氏前缀短名并保留别名映射', () => {
    const lines = [
      ...Array.from({ length: 10 }, () => '林黛玉说道：“一。”'),
      ...Array.from({ length: 25 }, () => '黛玉笑道：“二。”'),
      ...Array.from({ length: 10 }, () => '薛宝钗说道：“三。”'),
      ...Array.from({ length: 25 }, () => '宝钗笑道：“四。”'),
      ...Array.from({ length: 10 }, () => '凤姐儿说道：“五。”'),
      ...Array.from({ length: 25 }, () => '凤姐笑道：“六。”'),
      '林黛玉、薛宝钗与凤姐儿都在。',
    ];
    const text = lines.join('\n');

    const candidates = extractCharacterCandidates(text);
    const names = candidates.map((candidate) => candidate.name);
    const byName = new Map(candidates.map((candidate) => [candidate.name, candidate]));

    expect(byName.get('林黛玉')?.aliases).toContain('黛玉');
    expect(byName.get('薛宝钗')?.aliases).toContain('宝钗');
    expect(byName.get('凤姐儿')?.aliases).toContain('凤姐');
    for (const shorter of ['黛玉', '宝钗', '凤姐']) {
      expect(names).not.toContain(shorter);
    }

    const { aliasMap, allNames } = buildAliasIndex(candidates);
    const pairs = remapCooccurrences(buildCooccurrences(text, allNames), aliasMap);
    expect(pairs.length).toBeGreaterThan(0);
    for (const pair of pairs) {
      expect(pair.a.includes(pair.b) || pair.b.includes(pair.a)).toBe(false);
    }
  });

  it('弱来源姓氏短名不被低频长候选吞并', () => {
    const text = [
      ...Array.from({ length: 5 }, () => '王明来了。'),
      '王明夫人说道：“一。”',
    ].join('\n');

    const candidates = extractCharacterCandidates(text);
    const names = candidates.map((candidate) => candidate.name);

    expect(names).toContain('王明');
    expect(candidates.find((candidate) => candidate.name === '王明夫人')?.aliases ?? [])
      .not.toContain('王明');
  });

  it('保留完整姓名和角色称呼，不把传统字当作姓名', () => {
    const text = [
      '史湘云道：“二哥哥来了。”',
      '王熙凤笑道：“我来迟了。”',
      '王夫人说道：“宝玉，你过来。”',
      '尤二姐说道：“妹妹来了。”',
      '贾宝玉说道：“我来了。”',
      '说著贾母又笑道：“好。”',
      '应著说道：“是。”',
      '孔明云：“此计可行。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const expected of ['史湘云', '王熙凤', '王夫人', '尤二姐', '贾宝玉', '贾母', '孔明']) {
      expect(names).toContain(expected);
    }
    for (const noise of ['史湘', '王熙', '尤二', '著贾母', '应著', '孔明云']) {
      expect(names).not.toContain(noise);
    }
  });

  it('过滤泛称、动作词和地名，不生成泛称别名', () => {
    const text = [
      '林黛玉说道：“林妹妹来了。”',
      '林妹妹笑道：“姐姐好。”',
      '奶奶说道：“父母来了。”',
      '他收拾了扇子，并不理会。',
      '荣国府里，怡红院、潇湘馆、大观园都安静。',
    ].join('\n');

    const candidates = extractCharacterCandidates(text);
    const names = candidates.map((candidate) => candidate.name);

    for (const noise of [
      '奶奶', '父母', '收拾', '并不', '扇子',
      '荣国府', '怡红院', '潇湘馆', '大观园',
    ]) {
      expect(names).not.toContain(noise);
    }

    expect(names).toContain('林黛玉');
    expect(names).toContain('林妹妹');
    const sister = candidates.find((candidate) => candidate.name === '林妹妹');
    expect(sister).toBeDefined();
    expect(sister?.aliases ?? []).not.toContain('妹妹');
  });

  it('硬地名后缀在强说话人来源下仍被过滤', () => {
    const text = [
      '怡红院说道：“好。”',
      '大观园笑道：“好。”',
      '潇湘馆说道：“好。”',
      '荣国府笑道：“好。”',
      '贾宝玉说道：“好。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('贾宝玉');
    for (const place of ['怡红院', '大观园', '潇湘馆', '荣国府', '国府']) {
      expect(names).not.toContain(place);
    }
  });

  it('泛称频次高于具体称呼时也不生成泛称别名', () => {
    const text = [
      '妹妹说道：“一。”',
      '妹妹笑道：“二。”',
      '林妹妹说道：“三。”',
    ].join('\n');

    const candidates = extractCharacterCandidates(text);
    const names = candidates.map((candidate) => candidate.name);
    const sister = candidates.find((candidate) => candidate.name === '林妹妹');

    expect(names).toContain('林妹妹');
    expect(names).not.toContain('妹妹');
    expect(sister).toBeDefined();
    expect(sister?.aliases ?? []).not.toContain('妹妹');
  });

  it('泛称说话人不进入候选', () => {
    const text = [
      '婆子说道：“一。”',
      '嬷嬷笑道：“二。”',
      '老太太说道：“三。”',
      '头子说道：“四。”',
      '姨妈笑道：“五。”',
      '姥姥说道：“六。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toEqual([]);
  });

  it('红楼梦全量回归补充的通用词停用表已裁决', () => {
    const ratifiedGenericWords = [
      '姊妹', '小厮', '喜欢', '悄悄', '商议', '头儿', '好好', '吃酒',
      '料理', '去呢', '书房', '不多', '女孩儿', '嘱咐', '去请', '小子',
      '果子', '相干', '眼泪', '总不', '好容易', '梳洗', '晚饭', '嘻嘻',
      '样子', '故意', '老娘', '早晚', '空儿', '体面', '勉强', '去告诉',
      '嗳哟', '诧异', '姐妹', '妹子', '反倒', '奇怪', '微微', '恍惚',
      '来告诉', '厨房', '疑惑', '不顾', '远远', '婆婆', '伤感', '皆不',
      '时不',
    ];
    for (const word of ratifiedGenericWords) {
      expect(STOP_WORDS.has(word)).toBe(true);
    }
    for (const role of ['大夫', '太监']) {
      expect(ROLE_WORDS.has(role)).toBe(true);
      expect(STOP_WORDS.has(role)).toBe(false);
    }
  });

  it('isWeakContextNoise 判定弱来源噪声并豁免强来源', () => {
    expect(isWeakContextNoise(new Set<CandidateSource>(['action']), 10, 8)).toBe(true);
    expect(isWeakContextNoise(new Set<CandidateSource>(['scan']), 1, 1)).toBe(true);
    expect(isWeakContextNoise(new Set<CandidateSource>(['speaker']), 1, 1)).toBe(false);
    expect(isWeakContextNoise(new Set<CandidateSource>(['action', 'chapter']), 10, 10)).toBe(false);
  });

  it('弱来源候选在负面上下文占比过高时被生产路径删除', () => {
    const text = [
      '他拉贾玉起来。',
      '他推贾玉出去。',
      '他拽贾玉回来。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).not.toContain('贾玉');
  });

  it('强来源候选不被负面上下文门禁删除', () => {
    const text = [
      '贾玉说道：“一。”',
      '他拉贾玉起来。',
      '他推贾玉出去。',
      '他拽贾玉回来。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('贾玉');
  });

  it('出现不足 3 次的弱来源候选不进入上下文门禁', () => {
    const text = [
      '他拉贾玉起来。',
      '他推贾玉出去。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('贾玉');
  });

  it('弱来源候选出现在语法标记后不按负面上下文删除', () => {
    const text = Array.from({ length: 5 }, () => '我和贾玉说话。').join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('贾玉');
  });

  it('只有扫描证据的强名拼接被剔除，强名本身保留', () => {
    const text = [
      '贾母说道：“一。”',
      '王夫人说道：“二。”',
      '贾母王夫人都在。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('贾母');
    expect(names).toContain('王夫人');
    expect(names).not.toContain('贾母王');
  });

  it('称谓后缀只接受 1 字姓氏前缀', () => {
    const text = [
      '王夫人说道：“一。”',
      '邢夫人笑道：“二。”',
      '二夫人说道：“三。”',
      '大夫人笑道：“四。”',
      '宝二夫人说道：“五。”',
      '史太君夫人笑道：“六。”',
      '邢王二夫人说道：“七。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).toContain('王夫人');
    expect(names).toContain('邢夫人');
    for (const noise of ['二夫人', '大夫人', '宝二夫人', '史太君夫人', '邢王二夫人']) {
      expect(names).not.toContain(noise);
    }
  });

  it('软地名后缀不删除有强说话人证据的真实姓名，硬地名后缀仍过滤', () => {
    const text = [
      '王子轩说道：“一。”',
      '欧阳轩笑道：“二。”',
      '李观说道：“三。”',
      '王堂笑道：“四。”',
      '怡红院说道：“五。”',
      '大观园笑道：“六。”',
      '潇湘馆说道：“七。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const person of ['王子轩', '欧阳轩', '李观', '王堂']) {
      expect(names).toContain(person);
    }
    for (const place of ['怡红院', '大观园', '潇湘馆']) {
      expect(names).not.toContain(place);
    }
  });

  it('过滤名词、关系称谓和意义不明片段', () => {
    const text = [
      '玻璃说道：“一。”',
      '女婿笑道：“二。”',
      '姑爷说道：“三。”',
      '舅母笑道：“四。”',
      '姐因说道：“五。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['玻璃', '女婿', '姑爷', '舅母', '姐因']) {
      expect(names).not.toContain(noise);
    }
  });

  it('过滤弱来源普通名词并保留名词姓名白名单', () => {
    const text = [
      '他见了官司，又向汗巾问好。',
      '他见镜子，向伙计打听，跟在祖母后面。',
      '他见了珍珠，又向琥珀问好，回头见春燕走来。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['官司', '汗巾', '镜子', '伙计', '祖母']) {
      expect(names).not.toContain(noise);
    }
    for (const person of ['珍珠', '琥珀', '春燕']) {
      expect(names).toContain(person);
    }
  });

  it('过滤弱来源形容词/动词与切片，强上下文保留小名候选', () => {
    const weakText = [
      '他见标致，又向受用问好，和顽耍说话。',
      '他见小小，原来不见他。',
      '王夫人不等回完，便说：“好。”',
    ].join('\n');
    const weakNames = extractCharacterCandidates(weakText).map((candidate) => candidate.name);

    for (const noise of ['标致', '受用', '顽耍', '小小', '来不', '夫人不']) {
      expect(weakNames).not.toContain(noise);
    }

    const strongText = [
      '小小说道：“一。”',
      '含泪说道：“二。”',
      '分派说道：“三。”',
      '不依说道：“四。”',
    ].join('\n');
    const strongNames = extractCharacterCandidates(strongText).map((candidate) => candidate.name);

    expect(strongNames).toContain('小小');
    for (const noise of ['含泪', '分派', '不依']) {
      expect(strongNames).not.toContain(noise);
    }
  });

  it('过滤量词短语、亲属自称、官职和集合名词', () => {
    const text = [
      '那婆子便接声儿道：“一。”',
      '他见夫妇，又向心肠问好。',
      '他见家母，又向节度问好。',
      '他见节度使，仍叫一声儿。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['声儿', '一声儿', '夫妇', '心肠', '家母', '节度', '节度使']) {
      expect(names).not.toContain(noise);
    }
  });

  it('过滤称谓、服饰、动作短语与副词语气噪声', () => {
    const text = [
      '奶子说道：“一。”',
      '性子说道：“二。”',
      '他见裙子，又向快请看。',
      '他见小丫鬟，原来不惯，自幼见如此。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['奶子', '裙子', '快请', '不惯', '性子', '小丫鬟', '自幼']) {
      expect(names).not.toContain(noise);
    }
  });

  it('过滤身份称谓、亲属泛称、器物与建筑名词', () => {
    const text = [
      '小太监说道：“一。”',
      '干娘说道：“二。”',
      '他见学生，又向阴阳问好。',
      '他见祖父，又向笔砚问好。',
      '他见房舍，又见女学生。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['小太监', '干娘', '学生', '女学生', '阴阳', '祖父', '笔砚', '房舍']) {
      expect(names).not.toContain(noise);
    }
  });

  it('过滤词尾、器物、集合称谓与切片，并保留真实人物入画', () => {
    const text = [
      '自古说道：“一。”',
      '中所说道：“二。”',
      '他见包儿，又向麒麟问好。',
      '他见爷儿，又向送殡问好。',
      '宝玉一面看，一面问：“姐姐好？”',
      '入画说道：“三。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['包儿', '麒麟', '送殡', '爷儿', '玉一面', '中所', '自古']) {
      expect(names).not.toContain(noise);
    }
    expect(names).toContain('入画');
  });

  it('过滤光景切片、器物与夫人因切片', () => {
    const text = [
      '他见这般光景，又向灯笼问好。',
      '他见斗篷，又向风筝问好。',
      '王夫人因说道：“一。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['般光景', '灯笼', '斗篷', '风筝', '夫人因']) {
      expect(names).not.toContain(noise);
    }
  });

  it('过滤儿化词尾、情态动词与谓词切片', () => {
    const text = [
      '就是有亲戚一家儿来，你既有了人家儿。',
      '想凤姐必是懒待见人。',
      '见他年老，又见他事多。',
      '送顽意儿。',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    for (const noise of ['家儿', '懒待', '年老', '事多', '顽意儿']) {
      expect(names).not.toContain(noise);
    }
  });

  it('过滤普通名词胭脂并保留真实人物侍书与文官', () => {
    const text = [
      '他见胭脂，又拿起胭脂。',
      '侍书说道：“一。”',
      '文官笑道：“二。”',
    ].join('\n');

    const names = extractCharacterCandidates(text).map((candidate) => candidate.name);

    expect(names).not.toContain('胭脂');
    expect(names).toContain('侍书');
    expect(names).toContain('文官');
  });

  it('两字音译误判不产生大夫来的夫来切片', () => {
    const names = extractCharacterCandidates('请大夫来了。').map((candidate) => candidate.name);

    expect(names).not.toContain('夫来');
    expect(names).not.toContain('大夫来');
  });

  it('同辈共用姓氏与末字时补全简称', () => {
    const text = [
      '贾迎春说道：“一。”',
      '贾惜春说道：“二。”',
      ...Array.from({ length: 12 }, (_, index) => `探春说道：“${index}。”`),
    ].join('\n');

    const candidates = extractCharacterCandidates(text);
    const byName = new Map(candidates.map((candidate) => [candidate.name, candidate]));

    expect(byName.has('贾探春')).toBe(true);
    expect(byName.get('贾探春')?.aliases).toContain('探春');
    expect(byName.has('探春')).toBe(false);
  });

  it('弱证据的副词/动词被过滤，容易在强来源下保留', () => {
    const weakText = '他越发容易来吃，也觉得不妥。';
    const weakNames = extractCharacterCandidates(weakText).map((candidate) => candidate.name);
    for (const noise of ['越发', '容易', '来吃', '不妥']) {
      expect(weakNames).not.toContain(noise);
    }

    const strongText = '容易说道：“一。”容易笑道：“二。”';
    const strongNames = extractCharacterCandidates(strongText).map((candidate) => candidate.name);
    expect(strongNames).toContain('容易');
  });

  it('唯一姓氏全名自动归一，代词式短名保留歧义时不强并', () => {
    const text = [
      '第三回 贾宝玉初试云雨情',
      '贾宝玉说道：“一。”',
      '宝玉笑道：“二。”',
      ...Array.from({ length: 10 }, (_, index) => `甄宝玉说道：“甄${index}。”`),
      '贾代儒说道：“四。”',
      '代儒笑道：“五。”',
    ].join('\n');

    const candidates = extractCharacterCandidates(text);
    const names = candidates.map((candidate) => candidate.name);
    const byName = new Map(candidates.map((candidate) => [candidate.name, candidate]));

    expect(byName.get('贾宝玉')?.aliases).toContain('宝玉');
    expect(names).not.toContain('宝玉');
    expect(names).toContain('甄宝玉');
    expect(byName.get('甄宝玉')?.aliases ?? []).not.toContain('宝玉');
    expect(byName.get('贾代儒')?.aliases).toContain('代儒');
    expect(names).not.toContain('代儒');
  });
});

describe('isAllowedNameExtension 边界', () => {
  it('扫描末字扩展必须由更长候选自身的强来源支撑', () => {
    expect(isAllowedNameExtension('贾母王夫人', '贾母王', '贾母', new Set<CandidateSource>(['scan'])))
      .toBe(false);
    expect(isAllowedNameExtension(
      '贾母王夫人', '贾母王', '贾母', new Set<CandidateSource>(['scan', 'speaker']),
    )).toBe(true);
    expect(isAllowedNameExtension('贾宝玉', '贾宝玉', '贾宝', new Set<CandidateSource>(['scan'])))
      .toBe(false);
  });

  it('角色后缀与 云 说话上下文例外不受强烈来源限制', () => {
    expect(isAllowedNameExtension('王夫人说道：“一。”', '王夫人', '王', new Set<CandidateSource>(['scan'])))
      .toBe(true);
    expect(isAllowedNameExtension('史湘云道：“一。”', '史湘云', '史湘', new Set<CandidateSource>(['scan'])))
      .toBe(true);
    expect(isAllowedNameExtension('孔明云：“一。”', '孔明云', '孔明', new Set<CandidateSource>(['scan'])))
      .toBe(false);
  });
});

describe('isPhraseCandidate 边界', () => {
  it('间隔号音译名、复姓与音译名放行', () => {
    expect(isPhraseCandidate('保尔·柯察金')).toBe(false);
    expect(isPhraseCandidate('上官婉儿')).toBe(false);
    expect(isPhraseCandidate('拉尔夫')).toBe(false);
  });

  it('普通姓名放行', () => {
    expect(isPhraseCandidate('宝玉')).toBe(false);
    expect(isPhraseCandidate('贾宝玉')).toBe(false);
    expect(isPhraseCandidate('晴雯')).toBe(false);
  });

  it('动作短语被拒绝', () => {
    expect(isPhraseCandidate('拉平儿')).toBe(true);
    expect(isPhraseCandidate('推晴雯')).toBe(true);
    expect(isPhraseCandidate('来拉著宝玉')).toBe(true);
    expect(isPhraseCandidate('手来拉著宝玉')).toBe(true);
    expect(isPhraseCandidate('上宝玉')).toBe(true);
  });
});
