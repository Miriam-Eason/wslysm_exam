"use client";

import * as m from "motion/react-m";
import { motionTokens } from "@/components/arc/motion-tokens";

export { m };
export { Reorder } from "motion/react-m";
export {
  AnimatePresence,
  LayoutGroup,
  animate,
  useInView,
  useIsPresent,
  useMotionTemplate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
export type {
  AnimationPlaybackControls,
  HTMLMotionProps,
  MotionProps,
  MotionStyle,
  MotionValue,
  PanInfo,
  TargetAndTransition,
  Transition,
  Variants,
} from "motion/react";

export { motionTokens };
export { AppMotionProvider } from "./provider";
export { useLazyMount } from "./use-lazy-mount";

export const motionPresets = {
  fadeUp: {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 4 },
    transition: {
      duration: motionTokens.duration.standard,
      ease: [...motionTokens.ease.enter],
    },
  },
  scaleIn: {
    initial: { opacity: 0, scale: 0.96 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.96 },
    transition: motionTokens.spring.snappy,
  },
  overlayFade: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: {
      duration: motionTokens.duration.fast,
      ease: [...motionTokens.ease.standard],
    },
  },
} as const;
