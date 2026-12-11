export type Placement='library'|'between-sessions'|'reward'
export interface MonetizationService { present(placement:Placement):Promise<boolean> }
export const monetization:MonetizationService={async present(){return false}}

