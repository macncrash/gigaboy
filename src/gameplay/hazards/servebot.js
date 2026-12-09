// Rival sidewalk delivery bot trundling slowly across the road.
export default {
  id: 'servebot',
  label: 'SERVE BOT!',
  model: 'bot_servebot',
  radius: 0.6,
  order: 20,
  damage: { stars: 0.75, cost: 14, label: 'SERVE BOT' },
  spawn(ctx, at) {
    const { side } = at;
    const mesh = ctx.assets.instance(this.model);
    mesh.position.set(side * 6, 0, at.z);
    mesh.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; // face its travel dir
    ctx.root.add(mesh);
    const flag = mesh.userData.gb.nodes.flag;
    // Cross at a rate tied to the ride speed so the bot is reliably mid-road
    // when the player arrives — on slow levels a fixed rate let it finish
    // crossing and leave the lane before the (slow) player ever reached it.
    const cross = 0.2 * ctx.rider.baseSpeed;
    let t = 0;
    return {
      mesh,
      radius: this.radius,
      update(dt) {
        t += dt;
        mesh.position.x -= side * cross * dt; // crawl across the road
        mesh.position.y = Math.abs(Math.sin(t * 9)) * 0.03; // little trundle bob
        if (flag) flag.rotation.z = Math.sin(t * 5) * 0.25; // flag wobble
      },
    };
  },
};
