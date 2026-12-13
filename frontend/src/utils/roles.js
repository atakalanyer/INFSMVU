import { ROLES } from '../services/mockData';

export const isClubRep = (user) => user?.role === ROLES.CLUB_REP;
