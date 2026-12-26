import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { preprocessNovel, type PreprocessOutcome } from '../src/core/analysis/preprocess';

const novelPath = resolve(process.cwd(), '../resources/novel/txt/红楼梦.txt');

if (!existsSync(novelPath)) {
  console.warn(`[红楼梦本地提取回归] 跳过：未找到 ${novelPath}`);
}

describe.skipIf(!existsSync(novelPath))('红楼梦本地提取回归', () => {
  let result: PreprocessOutcome;

  beforeAll(() => {
    const buffer = readFileSync(novelPath);
    const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    result = preprocessNovel(data as ArrayBuffer);
  }, 120000);

  it('不产生动作短语候选并保留主要人物', () => {
    const names = result.candidates.map((candidate) => candidate.name);

    expect(result.candidates.length).toBeLessThanOrEqual(120);
    // 宝玉/代儒 已归一到完整姓名；王熙凤在正文中主要用常用称呼，任一形式保留即可。
    expect(names).toContain('贾宝玉');
    expect(names).not.toContain('宝玉');
    expect(names).toContain('贾代儒');
    expect(names).not.toContain('代儒');
    expect(names).toContain('贾探春');
    expect(names).not.toContain('探春');
    expect(names).toContain('贾迎春');
    expect(names).not.toContain('迎春');
    for (const person of ['春燕', '珍珠', '琥珀', '入画', '侍书', '文官']) {
      expect(names).toContain(person);
    }
    expect(names.some((name) => name === '王熙凤' || name === '凤姐儿' || name === '凤姐'))
      .toBe(true);
    for (const expected of [
      '林黛玉', '薛宝钗', '史湘云', '贾母',
      '王夫人', '平儿', '晴雯', '紫鹃', '尤二姐',
    ]) {
      expect(names).toContain(expected);
    }
    const aliasesOf = (name: string) => (
      result.candidates.find((candidate) => candidate.name === name)?.aliases ?? []
    );
    expect(aliasesOf('贾宝玉')).toContain('宝玉');
    expect(aliasesOf('贾代儒')).toContain('代儒');
    expect(aliasesOf('贾探春')).toContain('探春');
    expect(aliasesOf('贾迎春')).toContain('迎春');
    expect(aliasesOf('林黛玉')).toContain('黛玉');
    expect(aliasesOf('薛宝钗')).toContain('宝钗');
    expect(aliasesOf('凤姐儿')).toContain('凤姐');
    for (const noise of [
      '手来拉著宝玉', '著贾母', '著宝钗', '拉平儿', '推晴雯',
      '推紫鹃', '赦贾政', '纨探春', '命贾蓉', '里贾琏出来',
      '著李纨', '著香菱', '上拉著金桂',
      // 强名扫描拼接与多字 `夫人` 前缀
      '贾母王', '邢王二夫人', '大夫人', '二夫人', '宝二夫人', '史太君夫人', '王二',
      // v1.1.3 词类噪声与关系称谓
      '玻璃', '女婿', '越发', '容易', '来吃', '不妥', '姑爷', '舅母', '姐因',
      '暗暗', '快快', '半晌', '讲究', '不受用', '不止', '宁荣', '芙蓉',
      '孙女儿', '来不依', '接声儿', '姑娘不', '大夫来', '东西来',
      // v1.2.3 弱来源名词、职业泛称与截断切片
      '夫来', '官司', '汗巾', '镜子', '伙计', '祖母',
      // 形容词、动词、说话人前情态短语与截取切片
      '不依', '来不', '受用', '分派', '含泪', '标致', '顽耍', '小小', '夫人不',
      // 量词短语、亲属自称、官职和集合名词
      '声儿', '一声儿', '夫妇', '家母', '节度', '节度使', '心肠',
      // 称谓、服饰、动作短语与副词噪声
      '奶子', '裙子', '快请', '不惯', '性子', '小丫鬟', '自幼',
      // 身份称谓、亲属泛称、器物与建筑名词
      '阴阳', '小太监', '学生', '女学生', '祖父', '笔砚', '房舍', '干娘',
      // 词尾、器物、集合称谓与切片
      '包儿', '麒麟', '送殡', '爷儿', '玉一面', '中所', '自古',
      // 光景切片、器物与夫人因切片
      '般光景', '灯笼', '斗篷', '风筝', '夫人因',
      // v1.2.10 儿化词尾、情态动词与谓词切片
      '家儿', '懒待', '年老', '事多', '顽意儿',
      // v1.2.11 普通名词胭脂
      '胭脂',
    ]) {
      expect(names).not.toContain(noise);
    }
    // 扫描末字门槛截断的 `蒋玉` 补全为完整姓名 `蒋玉菡`。
    expect(names).not.toContain('蒋玉');
    expect(names).toContain('蒋玉菡');
  }, 120000);

  it('不把红楼梦地名和泛称作为人物', () => {
    const names = result.candidates.map((candidate) => candidate.name);

    for (const noise of [
      '荣国府', '宁府', '荣府', '怡红院', '潇湘馆', '大观园',
      '奶奶', '父母', '嫂子', '老婆子', '丫头子', '并不', '收拾',
      // 全量回归中占据 top 120 的高频通用词
      '银子', '丫鬟', '瞧瞧', '况且', '伏侍', '衣服', '昨儿', '来瞧',
      '亲戚', '若不', '光景', '闲话', '园子',
    ]) {
      expect(names).not.toContain(noise);
    }
    const fengJie = result.candidates.find((candidate) => candidate.name === '凤姐儿');
    expect(fengJie).toBeDefined();
    expect(fengJie?.aliases ?? []).not.toContain('姐儿');

    const relationTerms = result.relationshipMentions.map((mention) => mention.term);
    expect(relationTerms).toEqual(expect.arrayContaining(['姑爷', '舅母']));
    expect(result.relationshipMentions.every((mention) => mention.count > 0)).toBe(true);
  }, 120000);

  it('别名合并后共现不包含互为子串的人物对', () => {
    expect(result.cooccurrences.length).toBeGreaterThan(0);
    // preprocessNovel 走 buildCooccurrences 的前 40 对重映射切片，因此断言范围是该切片。
    for (const pair of result.cooccurrences) {
      expect(pair.a.includes(pair.b) || pair.b.includes(pair.a)).toBe(false);
    }
  }, 120000);
});
