/** Which of the modals that open on their own may show right now. They queue in
 * one fixed order, so each waits only for those before it and none can wait for
 * one behind it (that froze the game for good when a rank-up and the daily
 * reward arrived together):
 *
 *   offline summary → daily reward wheel → Merve's rank-up → decisions and requests
 *
 * The guides (tutorial slides, Merve's walkthrough, the caravan guide) come
 * before all of them. */
export interface ModalQueueInput {
  offlineSummary: boolean;
  tutorialVisible: boolean;
  mentorActive: boolean;
  caravanTutorialActive: boolean;
  dailyBonusPending: boolean;
  merveRankUp: boolean;
}

export interface ModalQueueResult {
  wheel: boolean;
  merveRankUp: boolean;
  /** decisions, villager requests, rival offers */
  interruptions: boolean;
}

export function modalQueue(i: ModalQueueInput): ModalQueueResult {
  const guided = i.tutorialVisible || i.mentorActive || i.caravanTutorialActive;
  const wheel = i.dailyBonusPending && !i.offlineSummary && !i.tutorialVisible;
  const merveRankUp = i.merveRankUp && !i.offlineSummary && !guided && !i.dailyBonusPending;
  const interruptions = !i.offlineSummary && !guided && !i.dailyBonusPending && !i.merveRankUp;
  return { wheel, merveRankUp, interruptions };
}
