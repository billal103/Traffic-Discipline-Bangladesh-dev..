// Shared shape for both vehicle-detail extractors (built-in OCR + Gemini).
// Keys match the ReportDraft fields so a result can be passed straight to
// the wizard's patch(). An empty string means "not visible / not found".
export type VehicleFields = {
  vehicleType: string;
  vehicleRegistration: string;
  vehicleColor: string;
  vehicleOwnerVisibleName: string;
};

export const EMPTY_VEHICLE_FIELDS: VehicleFields = {
  vehicleType: "",
  vehicleRegistration: "",
  vehicleColor: "",
  vehicleOwnerVisibleName: "",
};

export const VEHICLE_FIELD_KEYS = Object.keys(EMPTY_VEHICLE_FIELDS) as (keyof VehicleFields)[];

/** 0-1 per field: how sure the extractor is about that value. */
export type FieldConfidence = Record<keyof VehicleFields, number>;

export type ExtractResult = { fields: VehicleFields; confidence: FieldConfidence };

export type ExtractSource = "Gemini" | "OCR" | "Gemini + OCR";
