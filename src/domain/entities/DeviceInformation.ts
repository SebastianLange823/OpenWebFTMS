export interface DeviceInformation {
  readonly deviceName?: string | undefined;
  readonly manufacturerName?: string | undefined;
  readonly modelNumber?: string | undefined;
  readonly serialNumber?: string | undefined;
  readonly hardwareRevision?: string | undefined;
  readonly firmwareRevision?: string | undefined;
  readonly softwareRevision?: string | undefined;
  readonly batteryLevelPercent?: number | undefined;
}
