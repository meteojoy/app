import type { DefaultProps } from '@deck.gl/core';
import { BitmapLayer, type BitmapLayerProps } from '@deck.gl/layers';
import type { Texture } from '@luma.gl/core';
import { DATA_TILE_GLSL } from './data-tile';

/**
 * Egy adatcsempe kirajzolása: két időkocka értékét keveri (`blend`), majd a színskálából színez.
 * A mintavétel: `data-tile.ts`.
 *
 * Bizonytalanság (ha a két kockának van predictability-csempéje): az átlátszatlanság a
 * predictability-ből jön, `mix(minOpacity, 1, p / 100)`: a biztos előrejelzés fed, a teljesen
 * bizonytalan félig átlátszó. A deck.gl a réteg `opacity`-jét gammakorrigálja (^1/2.2); itt is, így
 * a mértékegység ugyanaz, mint az `INDEX_OPACITY`-é, és ahol nincs predictability, ugyanaz a kép.
 */
const uniformBlock = /* glsl */ `\
layout(std140) uniform indexLayerUniforms {
  float blend;
  float nodata;
  float scale;
  float valueOffset;
  vec2 domain;
  float uncertainty;
  float pNodata;
  float pScale;
  float pOffset;
  vec2 opacity;
} indexLayer;
`;

const fs = /* glsl */ `\
${uniformBlock}
uniform sampler2D currentTexture;
uniform sampler2D nextTexture;
uniform sampler2D colormapTexture;
uniform sampler2D pCurrentTexture;
uniform sampler2D pNextTexture;

${DATA_TILE_GLSL}
`;

const filterColor = /* glsl */ `\
  vec2 index = dataTile_blend(
    dataTile_sample(currentTexture, geometry.uv, indexLayer.nodata),
    dataTile_sample(nextTexture, geometry.uv, indexLayer.nodata),
    indexLayer.blend
  );
  float coverage = index.y;
  if (coverage <= 0.0) discard;
  float value = index.x * indexLayer.scale + indexLayer.valueOffset;
  float t = clamp((value - indexLayer.domain.x) / (indexLayer.domain.y - indexLayer.domain.x), 0.0, 1.0);
  vec4 ramp = textureLod(colormapTexture, vec2((t * 255.0 + 0.5) / 256.0, 0.5), 0.0);
  float opacity = 1.0;
  if (indexLayer.uncertainty > 0.5) {
    vec2 p = dataTile_blend(
      dataTile_sample(pCurrentTexture, geometry.uv, indexLayer.pNodata),
      dataTile_sample(pNextTexture, geometry.uv, indexLayer.pNodata),
      indexLayer.blend
    );
    float certainty = clamp((p.x * indexLayer.pScale + indexLayer.pOffset) / 100.0, 0.0, 1.0);
    opacity = pow(p.y > 0.5 ? mix(indexLayer.opacity.x, 1.0, certainty) : indexLayer.opacity.y, 1.0 / 2.2);
  }
  color = vec4(ramp.rgb, color.a * ramp.a * coverage * opacity);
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
    uncertainty: 'f32',
    pNodata: 'f32',
    pScale: 'f32',
    pOffset: 'f32',
    opacity: 'vec2<f32>',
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
  /**
   * Az átlátszatlanságot a két kocka predictability-csempéje adja; ilyenkor a réteg `opacity`-je
   * 1 legyen. A képek akkor sem lehetnek üresek, ha ez hamis (a deck.gl a kép → `null` váltásnál
   * elhasal): ilyenkor az index csempéi állnak a helyükön, és a shader nem olvassa őket.
   */
  certain: boolean;
  certaintyImage: ImageInput;
  nextCertaintyImage: ImageInput;
  certaintyEncoding: { nodata: number; scale: number; offset: number };
  /** A teljesen bizonytalan pont, illetve a predictability nélküli pont átlátszatlansága. */
  certaintyOpacity: [number, number];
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
  certain: false,
  certaintyImage: { type: 'image', value: null, async: true },
  nextCertaintyImage: { type: 'image', value: null, async: true },
  certaintyEncoding: { nodata: 255, scale: 1, offset: 0 },
  certaintyOpacity: [1, 1],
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
    const { certain, certaintyImage, nextCertaintyImage, certaintyEncoding, certaintyOpacity } =
      this.props;
    if (!image || !nextImage || !colormap) return;
    const p = certain && !!certaintyImage && !!nextCertaintyImage;
    this.state.model?.shaderInputs.setProps({
      indexLayer: {
        currentTexture: image as Texture,
        nextTexture: nextImage as Texture,
        colormapTexture: colormap as Texture,
        // predictability nélkül is kell textúra a mintavevőkhöz: az indexé, de nem olvassuk
        pCurrentTexture: (p ? certaintyImage : image) as Texture,
        pNextTexture: (p ? nextCertaintyImage : nextImage) as Texture,
        blend,
        nodata,
        scale,
        valueOffset: offset,
        domain,
        uncertainty: p ? 1 : 0,
        pNodata: certaintyEncoding.nodata,
        pScale: certaintyEncoding.scale,
        pOffset: certaintyEncoding.offset,
        opacity: certaintyOpacity,
      },
    });
    super.draw(opts);
  }
}
