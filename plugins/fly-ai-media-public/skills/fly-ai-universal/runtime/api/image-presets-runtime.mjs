import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(new URL('./image-presets.json', import.meta.url), 'utf8'));
export const imagePresets = data;
export const imagePresetCategories = [
    { id: 'design', title: '设定图' },
    { id: 'storyboard', title: '分镜叙事' },
    { id: 'space', title: '空间机位' },
    { id: 'texture', title: '质感调节' },
];
export const portraitDimensions = [
    { id: 'subject_scene_fusion', title: '人景', options: ['轻度对齐', '自然融合', '深度融合'] },
    { id: 'lighting_fusion', title: '光影', options: ['柔和补光', '自然匹配', '氛围强化'] },
    { id: 'skin_texture', title: '肤质', options: ['清透修饰', '自然肤质', '真实肌理'] },
    { id: 'surface_texture', title: '纹理', options: ['柔和纹理', '自然纹理', '颗粒质感'] },
    { id: 'sharpness', title: '锐度', options: ['柔焦', '标准清晰', '高清锐化'] },
];
export const getImagePreset = (id) => imagePresets.find(preset => preset.id === id);
export const isImagePresetMode = (mode) => mode === 'image';
export const getImagePresetInputError = (preset, text, imageCount) => {
    if (preset.requirement === 'image' && imageCount < 1)
        return '请上传参考图片';
    if (preset.requirement === 'prompt' && !text.trim())
        return '请描述剧情内容';
    if (preset.requirement === 'prompt_or_image' && !text.trim() && imageCount < 1)
        return '请输入描述或上传参考图片';
    return null;
};
export function getImagePresetDefaults(preset, ratios, resolutions) {
    const aspectRatio = preset.aspectRatio && ratios.includes(preset.aspectRatio) ? preset.aspectRatio
        : preset.aspectRatio === '2:1' && ratios.includes('21:9') ? '21:9'
            : preset.aspectRatio && ratios.includes('16:9') ? '16:9' : undefined;
    const resolution = resolutions.find(value => value.toUpperCase().startsWith(preset.resolution));
    return { ...(aspectRatio ? { aspectRatio } : {}), ...(resolution ? { resolution } : {}) };
}
export function compileImagePreset({ selection, text, imageCount, aspectRatio }) {
    const preset = getImagePreset(selection.id);
    if (!preset)
        throw new Error('图片预设已失效，请重新选择');
    const error = getImagePresetInputError(preset, text, imageCount);
    if (error)
        throw new Error(error);
    let template = preset.template.replaceAll('{aspectRatio}', aspectRatio);
    // These templates also support text-only creation: do not describe a nonexistent reference image.
    if (!imageCount)
        template = template.replaceAll('输入图片', '用户描述').replaceAll('输入图像', '用户描述').replaceAll('原图', '描述设定').replaceAll('参考图', '描述设定');
    if (preset.id === '720_panoramic' && aspectRatio !== '2:1') {
        template = `生成 ${aspectRatio} 宽幅全景参考图，表现完整空间与环绕视野。保持场景结构、材质、光照与主体一致，地平线平稳，无文字水印。当前画幅不作为可无缝拼接的标准球面全景。`;
    }
    const portrait = preset.id === 'portrait_texture_adjustment' ? portraitDimensions.map(dimension => {
        const value = selection.portrait?.[dimension.id];
        return `${dimension.title}：${value && dimension.options.includes(value) ? value : dimension.options[1]}`;
    }).join('；') : '';
    return [
        `图片预设：${preset.title}`,
        imageCount ? '以提供的参考图片为依据，保留主体身份、外观与原有画风。' : '根据下面的用户描述建立主体与视觉风格，不假设存在参考图片。',
        template,
        portrait ? `质感设置：${portrait}。仅调整质感，不改变人物身份。` : '',
        `输出为一张完整图片，整体画幅 ${aspectRatio}。`,
        text.trim() ? `用户补充要求：\n${text.trim()}` : '',
    ].filter(Boolean).join('\n\n');
}
