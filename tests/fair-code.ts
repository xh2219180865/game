import {encodeCampaign,fairInvitation,parseCampaign} from '../src/core/campaign.ts';

export function fairCode(code:string):string{
  return encodeCampaign(fairInvitation(parseCampaign(code)!));
}
