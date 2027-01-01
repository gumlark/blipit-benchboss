import { expect, it } from "vitest";
import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Scene,
  SpotLight,
  Texture,
} from "three";
import { lightStage } from "@blipit/sports-core/stage";
import { arenaLighting } from "./lighting";

function setup() {
  const scene = new Scene();
  const sky = new Color(0x081723);
  scene.background = sky;
  const haze = new Fog(0x163047, 85, 290);
  scene.fog = haze;
  const audience = new Group();
  const fallback = new Mesh(new BoxGeometry(), new MeshLambertMaterial());
  audience.add(fallback);
  const outer = new BoxGeometry(280, 2, 125);
  const tier = new Mesh(outer, new MeshBasicMaterial({ color: 0x20364a }));
  const sign = new Mesh(outer, new MeshBasicMaterial({ map: new Texture() }));
  const glass = new Mesh(outer, new MeshBasicMaterial({ transparent: true }));
  const ice = new Mesh(new BoxGeometry(200, 0.01, 85), new MeshBasicMaterial());
  scene.add(audience, tier, sign, glass, ice);
  const update = arenaLighting(scene, audience);
  const [key, rim] = scene.children.filter((e) => e instanceof DirectionalLight);
  const fill = scene.children.find((e) => e instanceof HemisphereLight)!;
  const spots = scene.children.filter((e) => e instanceof SpotLight);
  return {
    scene,
    sky,
    haze,
    audience,
    fallback,
    tier,
    sign,
    glass,
    ice,
    key,
    rim,
    fill,
    spots,
    update,
  };
}

it("restores the original arena exactly after repeated switches without replacing scene resources", () => {
  const { scene, sky, haze, tier, key, rim, fill, spots, update } = setup();
  const base = lightStage(new Scene());
  const original = scene.children.slice();
  const seat = tier.material.color.clone();
  for (let i = 0; i < 5; i++) {
    expect(update()).toBe(true);
    expect(update("Evening")).toBe(false);
    expect(sky.getHex()).toBe(0x081723);
    expect(haze.color.getHex()).toBe(0x163047);
    expect(tier.material.color).toEqual(seat);
    expect(fill.groundColor).toEqual(base.fill.groundColor);
    for (const [source, normal] of [
      [key, base.key],
      [rim, base.rim],
      [fill, base.fill],
    ]) {
      expect(source.color).toEqual(normal.color);
      expect(source.position).toEqual(normal.position);
      expect(source.intensity).toBe(normal.intensity);
    }
    expect(spots.every((light) => !light.visible)).toBe(true);
    expect(scene.children.every((object, n) => object === original[n])).toBe(true);
    expect(scene.children.length).toBe(original.length);
    update("Matinee");
    update("Night");
  }
});

it("raises the afternoon fill and aims three night fixtures inside the rink without tinting signs or ice", () => {
  const { sky, tier, sign, glass, ice, key, rim, fill, spots, update } = setup();
  const seat = tier.material.color.r,
    normal = fill.intensity,
    edge = rim.intensity;
  update("Matinee");
  const day = sky.b;
  expect(fill.intensity).toBeGreaterThan(normal);
  expect(fill.color.b).toBeGreaterThan(fill.color.r);
  expect(tier.material.color.r).toBeGreaterThan(seat);
  update("Night");
  expect(update("Night")).toBe(false);
  expect(fill.intensity).toBeLessThan(normal);
  expect(rim.intensity).toBeGreaterThan(edge);
  expect(key.color.r).toBeGreaterThan(key.color.b);
  expect(sky.b).toBeLessThan(day);
  expect(tier.material.color.r).toBeLessThan(seat);
  expect(spots).toHaveLength(3);
  for (const spot of spots) {
    expect(spot.visible).toBe(true);
    expect(spot.castShadow).toBe(false);
    expect(spot.position.y).toBe(61);
    expect(spot.position.distanceTo(spot.target.position)).toBeLessThan(spot.distance);
    expect(Math.abs(spot.target.position.x)).toBeLessThan(89);
  }
  for (const mesh of [sign, glass, ice]) expect(mesh.material.color.getHex()).toBe(0xffffff);
});

it("applies a selected time to late-arriving spectator meshes once per shared material", () => {
  const { audience, fallback, update } = setup();
  update("Night");
  const section = new Group(),
    coat = new MeshBasicMaterial();
  section.add(new Mesh(new BoxGeometry(), coat), new Mesh(new BoxGeometry(), coat));
  audience.add(section);
  expect(update("Night")).toBe(true);
  expect(coat.color).toEqual(fallback.material.color);
  expect(update("Night")).toBe(false);
  expect(coat.color.r).toBeLessThan(1);
  update("Evening");
  expect(coat.color).toEqual(new Color(0xffffff));
});
