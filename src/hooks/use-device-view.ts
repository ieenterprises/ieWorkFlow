"use client";

import * as React from "react";

export type DeviceType = "phone" | "tablet" | "desktop";

export interface DeviceViewState {
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  deviceType: DeviceType;
}

export function useDeviceView(): DeviceViewState {
  const [state, setState] = React.useState<DeviceViewState>({
    isPhone: false,
    isTablet: false,
    isDesktop: true,
    deviceType: "desktop",
  });

  React.useEffect(() => {
    const checkDevice = () => {
      const width = window.innerWidth;
      if (width < 768) {
        setState({
          isPhone: true,
          isTablet: false,
          isDesktop: false,
          deviceType: "phone",
        });
      } else if (width < 1024) {
        setState({
          isPhone: false,
          isTablet: true,
          isDesktop: false,
          deviceType: "tablet",
        });
      } else {
        setState({
          isPhone: false,
          isTablet: false,
          isDesktop: true,
          deviceType: "desktop",
        });
      }
    };

    checkDevice();
    window.addEventListener("resize", checkDevice);
    return () => window.removeEventListener("resize", checkDevice);
  }, []);

  return state;
}
