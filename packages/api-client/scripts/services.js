// The services whose OpenAPI documents the api-client keeps as snapshots, with the address a locally started one
// listens on and the environment variable that overrides it.
export const SERVICES = [
  {
    name: "delivery",
    title: "Delivery",
    service: "delivery-service",
    urlVariable: "HOOKFERRY_DELIVERY_URL",
    defaultUrl: "http://127.0.0.1:8093",
  },
  {
    name: "management",
    title: "Management",
    service: "management-service",
    urlVariable: "HOOKFERRY_MANAGEMENT_URL",
    defaultUrl: "http://127.0.0.1:8091",
  },
];
