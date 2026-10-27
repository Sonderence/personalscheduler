export const TIERS=['free','premium','pro'];
export const ELEMENT_THEMES=['Spiketail','Fire','Earth','Forest','Air','Metal','Ice','Water','Thunder'];
export const FANTASY_THEMES=['Fairy','Unicorn','Dragon','Phoenix','Golem','Goblin','Siren','Basilisk','Griffin'];
export const ALL_THEMES=[...ELEMENT_THEMES,...FANTASY_THEMES];
export const premiumTier=tier=>tier==='premium'||tier==='pro';
export const themeAllowed=(theme,tier)=>ELEMENT_THEMES.includes(theme==='Grass'?'Spiketail':theme)||(premiumTier(tier)&&FANTASY_THEMES.includes(theme));
export const visibleTheme=(theme,tier)=>themeAllowed(theme,tier)?(theme==='Grass'?'Spiketail':theme):'Spiketail';
