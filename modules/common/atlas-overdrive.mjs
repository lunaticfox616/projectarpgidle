export const overdriveGap = (fight, recommended) => {
    const gap = fight - recommended;
    return Number.isInteger(gap) && gap >= 4 && gap <= 24 ? gap : 0;
};
