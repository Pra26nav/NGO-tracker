import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "healthy",
      service: "black-hole-ledger-web",
      version: "2.5.0",
      timestamp: new Date().toISOString(),
      contracts: {
        network: "Polygon Amoy",
        escrowAddress: "0x3Af19B02cD319985E1e012399F319114d5e56E1",
      },
    },
    { status: 200 }
  );
}
