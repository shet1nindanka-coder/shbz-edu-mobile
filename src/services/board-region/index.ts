// The picture of a framed area of the lesson whiteboard («Сдать решение»): the device hook `renderBoardRegion` of the mock
// backend (`src/providers/services.ts`). A real server draws the picture itself; the screens send only the frame.
export { renderBoardRegion } from './render-board-region';
export type { BoardRegionRequest } from './region-layout';
