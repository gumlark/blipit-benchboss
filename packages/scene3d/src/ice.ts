import { MeshBasicMaterial, type Texture } from "three";

/** The overhead fixtures have virtual images 61 feet under the sheet.
 * A rough sheet spreads each reflection along the view direction. The
 * line work stays below the specular layer, including in crease close-ups.
 */
export function iceSurface(map: Texture) {
  map.anisotropy = 8;
  const material = new MeshBasicMaterial({ map });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 sheetPosition;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n sheetPosition = (modelMatrix * vec4(position,1.0)).xyz;",
      );
    shader.fragmentShader =
      "varying vec3 sheetPosition;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
      vec2 coord=sheetPosition.xz;
      vec2 corner=max(abs(coord)-vec2(72.,14.5),vec2(0.));
      float edgeDistance=max(0.,28.-length(corner));
      vec3 sight=normalize(cameraPosition-sheetPosition);
      float tilt=clamp(sight.y,0.,1.);
      vec2 reflected=coord-sight.xz*61./max(.01,tilt);
      vec2 bulb=vec2(abs(mod(reflected.x+11.5,23.)-11.5),abs(abs(reflected.y)-32.));
      vec2 spread=max(vec2(0.),bulb-vec2(7.4,.8))*vec2(.34,.24);
      float glint=exp(-dot(spread,spread))*(1.-smoothstep(99.,111.,abs(reflected.x)));
      float fresnel=pow(1.-tilt,3.);
      float rim=1.-smoothstep(.0,4.,edgeDistance);
      float bank=1.-smoothstep(.0,15.,edgeDistance);
      float wear=sin(coord.x*.36+sin(coord.y*.14))*.007 + sin(coord.y*.87+coord.x*.27)*.006;
      diffuseColor.rgb *= vec3(.945,.968,.98) - vec3(.31,.245,.19)*rim - .09*bank + wear;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.47,.61),.43*fresnel);
      diffuseColor.rgb+=vec3(.15,.17,.2)*glint;
      `,
      );
  };
  return material;
}
