'use strict';

{
  const { test, check, show } = Kit;

  LiftTests({ test, check });
  TractionTests({ test, check });
  if (typeof DrawingTests !== 'undefined') DrawingTests({ test, check });
  TractionDrawingTests({ test, check });
  NoiseTests({ test, check });
  ComputerTests({ test, check });
  FloorTests({ test, check });
  SelectorTests({ test, check });
  DoorTests({ test, check });
  FrameTests({ test, check });
  TrafficTests({ test, check });
  NudgingTests({ test, check });
  RelayLogicTests({ test, check });
  TwoSpeedTests({ test, check });
  MrlTests({ test, check });

  show();
}
