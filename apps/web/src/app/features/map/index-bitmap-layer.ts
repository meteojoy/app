import type { DefaultProps } from '@deck.gl/core';
import { BitmapLayer, type BitmapLayerProps } from '@deck.gl/layers';
import type { Texture } from '@luma.gl/core';

/**
 * Egy adatcsempe kirajzolása: két időkocka értékét keveri (`blend`), majd a színskálából színez.
 *
 * A csempe 257 × 257 mintás, és az i. minta a csempe i/256 pontjában van (sarokmintavétel), így a
 * szomszédos csempék széle közös. A bilineáris interpolációt kézzel végezzük, hogy a nodata
 * (tenger) ne keveredjen bele az értékekbe: a hiányzó mintákat kihagyjuk, a súlyt újranormáljuk,
 * és a pont csak akkor látszik, ha a súly legalább fele érvényes (a partvonal így a cellák között
 * félúton fut).
 */
const uniformBlock = /* glsl */ `\
layout(std140) uniform indexLayerUniforms {
  float blend;
  float nodata;
  float scale;
  float valueOffset;
  vec2 domain;
} indexLayer;
`;

const fs = /* glsl */ `\
${uniformBlock}
uniform sampler2D currentTexture;
uniform sampler2D nextTexture;
uniform sampler2D colormapTexture;

// (érték, érvényes súly) a csempe uv pontjában
vec2 indexLayer_sample(sampler2D image, vec2 uv) {
  vec2 p = clamp(uv, 0.0, 1.0) * 256.0;
  vec2 cell = min(floor(p), vec2(255.0));
  vec2 f = p - cell;
  ivec2 i = ivec2(cell);
  float sum = 0.0;
  float weight = 0.0;
  for (int dy = 0; dy <= 1; dy++) {
    for (int dx = 0; dx <= 1; dx++) {
      float raw = floor(texelFetch(image, i + ivec2(dx, dy), 0).r * 255.0 + 0.5);
      float w = (dx == 0 ? 1.0 - f.x : f.x) * (dy == 0 ? 1.0 - f.y : f.y);
      if (raw != indexLayer.nodata) {
        sum += raw * w;
        weight += w;
      }
    }
  }
  return vec2(weight > 0.0 ? sum / weight : 0.0, weight);
}
`;

const filterColor = /* glsl */ `\
  vec2 a = indexLayer_sample(currentTexture, geometry.uv);
  vec2 b = indexLayer_sample(nextTexture, geometry.uv);
  float wa = step(0.5, a.y);
  float wb = step(0.5, b.y);
  float coverage = mix(wa, wb, indexLayer.blend);
  if (coverage <= 0.0) discard;
  float raw = mix(wa > 0.0 ? a.x : b.x, wb > 0.0 ? b.x : a.x, indexLayer.blend);
  float value = raw * indexLayer.scale + indexLayer.valueOffset;
  float t = clamp((value - indexLayer.domain.x) / (indexLayer.domain.y - indexLayer.domain.x), 0.0, 1.0);
  vec4 ramp = textureLod(colormapTexture, vec2((t * 255.0 + 0.5) / 256.0, 0.5), 0.0);
  color = vec4(ramp.rgb, color.a * ramp.a * coverage);
`;

const indexLayerModule = {
  name: 'indexLayer',
  vs: uniformBlock,
  fs,
  uniformTypes: {
    blend: 'f32',
    nodata: 'f32',
    scale: 'f32',
    valueOffset: 'f32',
    domain: 'vec2<f32>',
  },
} as const;

type ImageInput = BitmapLayerProps['image'];

export interface IndexBitmapLayerProps {
  /** A következő időkocka csempéje (`image` az aktuális). */
  nextImage: ImageInput;
  /** 256 × 1 px-es színskála. */
  colormap: ImageInput;
  blend: number;
  nodata: number;
  scale: number;
  offset: number;
  /** A színskála két vége a dekódolt értéken (index: 0–100). */
  domain: [number, number];
}

const defaultProps: DefaultProps<IndexBitmapLayerProps & BitmapLayerProps> = {
  ...BitmapLayer.defaultProps,
  nextImage: { type: 'image', value: null, async: true },
  colormap: { type: 'image', value: null, async: true },
  blend: 0,
  nodata: 255,
  scale: 1,
  offset: 0,
  domain: [0, 100],
};

export class IndexBitmapLayer extends BitmapLayer<Required<IndexBitmapLayerProps>> {
  static override layerName = 'IndexBitmapLayer';
  static override defaultProps = defaultProps;

  override getShaders() {
    const shaders = super.getShaders();
    return {
      ...shaders,
      modules: [...shaders.modules, indexLayerModule],
      inject: { 'fs:DECKGL_FILTER_COLOR': filterColor },
    };
  }

  override draw(opts: Parameters<BitmapLayer['draw']>[0]): void {
    const { image, nextImage, colormap, blend, nodata, scale, offset, domain } = this.props;
    if (!image || !nextImage || !colormap) return;
    this.state.model?.shaderInputs.setProps({
      indexLayer: {
        currentTexture: image as Texture,
        nextTexture: nextImage as Texture,
        colormapTexture: colormap as Texture,
        blend,
        nodata,
        scale,
        valueOffset: offset,
        domain,
      },
    });
    super.draw(opts);
  }
}
