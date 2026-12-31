import type { DefaultProps } from '@deck.gl/core';
import { BitmapLayer, type BitmapLayerProps } from '@deck.gl/layers';
import type { Texture } from '@luma.gl/core';
import { DATA_TILE_GLSL } from './data-tile';

/**
 * Egy adatcsempe ferde csíkozásként: minél nagyobb az érték, annál vastagabb és fedőbb a csík, így
 * az alatta lévő index színe is látszik. A csíkokat fehér szegély választja el a piros indextől.
 *
 * A csíkok a térképhez vannak rögzítve (a csempehatáron és mozgatáskor sem csúsznak el), a közük
 * viszont a képernyőn marad `SPACING` és a kétszerese között: nagyításkor a csíkok közé fokozatosan
 * újak nőnek.
 */
const uniformBlock = /* glsl */ `\
layout(std140) uniform hatchLayerUniforms {
  float blend;
  float nodata;
  float scale;
  float valueOffset;
  vec2 domain;
  float period;
  float phase;
  float infill;
  float pixelRatio;
  float slant;
  vec3 stripe;
} hatchLayer;
`;

const fs = /* glsl */ `\
${uniformBlock}
uniform sampler2D currentTexture;
uniform sampler2D nextTexture;
${DATA_TILE_GLSL}
`;

const filterColor = /* glsl */ `\
  vec2 hatch = dataTile_blend(
    dataTile_sample(currentTexture, geometry.uv, hatchLayer.nodata),
    dataTile_sample(nextTexture, geometry.uv, hatchLayer.nodata),
    hatchLayer.blend
  );
  float amount = hatch.x * hatchLayer.scale + hatchLayer.valueOffset;
  if (hatch.y <= 0.0 || amount < hatchLayer.domain.x) discard;
  float strength =
    clamp((amount - hatchLayer.domain.x) / (hatchLayer.domain.y - hatchLayer.domain.x), 0.0, 1.0);
  float px = hatchLayer.pixelRatio;
  float along = fract((gl_FragCoord.x - hatchLayer.slant * gl_FragCoord.y + hatchLayer.phase) / hatchLayer.period);
  // merőleges távolság a legközelebbi fő csíktól, illetve a két fő csík közti köztes csíktól
  float toMain = (0.5 - abs(along - 0.5)) * hatchLayer.period * 0.7071;
  float toInfill = abs(along - 0.5) * hatchLayer.period * 0.7071;
  float width = mix(0.7, 2.1, strength) * px;
  float distance = min(toMain - width, toInfill - width * hatchLayer.infill + (1.0 - hatchLayer.infill) * 2.0 * px);
  float core = 1.0 - smoothstep(-0.5, 0.5, distance);
  float casing = 1.0 - smoothstep(-0.5, 0.5, distance - 0.9 * px);
  color = vec4(
    mix(vec3(1.0), hatchLayer.stripe, core),
    color.a * hatch.y * mix(0.55, 1.0, strength) * mix(0.6 * casing, 1.0, core)
  );
`;

const hatchLayerModule = {
  name: 'hatchLayer',
  vs: uniformBlock,
  fs,
  uniformTypes: {
    blend: 'f32',
    nodata: 'f32',
    scale: 'f32',
    valueOffset: 'f32',
    domain: 'vec2<f32>',
    period: 'f32',
    phase: 'f32',
    infill: 'f32',
    pixelRatio: 'f32',
    slant: 'f32',
    stripe: 'vec3<f32>',
  },
} as const;

/** A csíkok vízszintes köze egész nagyítási szinten, CSS-pixelben. */
const SPACING = 11;

/**
 * A csíkozás a képernyőn: `period` és `phase` eszközpixelben, `infill` (0–1) a köztes csíkok
 * vastagsága. Az `origin` a térkép (0°, 0°) pontja a képernyőn, CSS-pixelben: ehhez van rögzítve.
 * A `slant` a csíkok iránya: 1 vagy −1.
 */
export function hatchPattern(
  zoom: number,
  origin: readonly [number, number],
  bufferHeight: number,
  pixelRatio: number,
  slant = 1,
): { period: number; phase: number; infill: number } {
  const infill = zoom - Math.floor(zoom);
  const period = SPACING * 2 ** infill * pixelRatio;
  // a gl_FragCoord y tengelye alulról fölfelé nő
  const offset = slant * bufferHeight - (origin[0] + slant * origin[1]) * pixelRatio;
  return { period, phase: ((offset % period) + period) % period, infill };
}

type ImageInput = BitmapLayerProps['image'];

export interface HatchBitmapLayerProps {
  /** A következő időkocka csempéje (`image` az aktuális). */
  nextImage: ImageInput;
  blend: number;
  nodata: number;
  scale: number;
  offset: number;
  /** A dekódolt érték, ahonnan a csíkozás látszik, és ahol a legerősebb. */
  domain: [number, number];
  /** A csík színe, 0–1 közötti sRGB-összetevők. */
  stripe: [number, number, number];
  /** A csíkok iránya, 1 vagy −1: két egymásra eső csíkozás így rácsot ad, és mindkettő látszik. */
  slant?: number;
}

const defaultProps: DefaultProps<HatchBitmapLayerProps & BitmapLayerProps> = {
  ...BitmapLayer.defaultProps,
  nextImage: { type: 'image', value: null, async: true },
  blend: 0,
  nodata: 255,
  scale: 1,
  offset: 0,
  domain: [0, 100],
  stripe: [1, 0, 0],
  slant: 1,
};

export class HatchBitmapLayer extends BitmapLayer<Required<HatchBitmapLayerProps>> {
  static override layerName = 'HatchBitmapLayer';
  static override defaultProps = defaultProps;

  override getShaders() {
    const shaders = super.getShaders();
    return {
      ...shaders,
      modules: [...shaders.modules, hatchLayerModule],
      inject: { 'fs:DECKGL_FILTER_COLOR': filterColor },
    };
  }

  override draw(opts: Parameters<BitmapLayer['draw']>[0]): void {
    const { image, nextImage, blend, nodata, scale, offset, domain, stripe, slant } = this.props;
    if (!image || !nextImage) return;
    const { viewport, device } = this.context;
    const [, bufferHeight] = device.getDefaultCanvasContext().getDrawingBufferSize();
    const pixelRatio = bufferHeight / viewport.height;
    const [x, y] = viewport.project([0, 0]) as [number, number];
    this.state.model?.shaderInputs.setProps({
      hatchLayer: {
        currentTexture: image as Texture,
        nextTexture: nextImage as Texture,
        blend,
        nodata,
        scale,
        valueOffset: offset,
        domain,
        ...hatchPattern(viewport.zoom, [x, y], bufferHeight, pixelRatio, slant),
        pixelRatio,
        slant,
        stripe,
      },
    });
    super.draw(opts);
  }
}
