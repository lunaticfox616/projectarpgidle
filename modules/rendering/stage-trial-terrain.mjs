/** Keep each official trial's Pro palette paired with its existing scenery region. */
const trialTerrain = (region, rear, lip, earth) => Object.freeze({ region, name: region,
    rearContact: Object.freeze({ ink: rear, dots: 9 }),
    nearEdge: Object.freeze({ lip, earth, dots: 8, lateralDots: 24 }), southTaper: true });

export const TRIAL_TERRAIN = Object.freeze({
    trial_1: trialTerrain('trial-01', '#453638', '#403333', '#261f24'),
    trial_2: trialTerrain('trial-02', '#40363c', '#4b3d3d', '#282229'),
    trial_3: trialTerrain('trial-03', '#31382c', '#3a3c30', '#212822'),
    trial_4: trialTerrain('trial-04', '#392d36', '#48333c', '#251e2b'),
    trial_5: trialTerrain('trial-05', '#394653', '#525f6c', '#273140'),
});
