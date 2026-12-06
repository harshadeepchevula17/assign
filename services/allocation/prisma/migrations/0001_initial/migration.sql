-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "allocation";

-- CreateTable
CREATE TABLE "Centre" (
    "id" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "groundFloorSeats" INTEGER NOT NULL,
    "regularSeats" INTEGER NOT NULL,

    CONSTRAINT "Centre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CentreCapacity" (
    "id" TEXT NOT NULL,
    "centreId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CentreCapacity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExaminationShift" (
    "id" TEXT NOT NULL,
    "centreId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,
    "groundFloorCapacity" INTEGER NOT NULL DEFAULT 0,
    "groundFloorUsed" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ExaminationShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeatAllocation" (
    "applicationId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "centreId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "groundFloor" BOOLEAN NOT NULL DEFAULT false,
    "scribe" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatAllocation_pkey" PRIMARY KEY ("applicationId")
);

-- CreateTable
CREATE TABLE "OutboxEvent" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "correlationId" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "lockedUntil" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessedEvent" (
    "eventId" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessedEvent_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "AllocationRequest" (
    "applicationId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "preferences" JSONB NOT NULL,
    "groundFloor" BOOLEAN NOT NULL DEFAULT false,
    "scribe" BOOLEAN NOT NULL DEFAULT false,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AllocationRequest_pkey" PRIMARY KEY ("applicationId")
);

-- CreateTable
CREATE TABLE "PaymentConfirmation" (
    "applicationId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentConfirmation_pkey" PRIMARY KEY ("applicationId")
);

-- CreateIndex
CREATE INDEX "CentreCapacity_centreId_idx" ON "CentreCapacity"("centreId");

-- CreateIndex
CREATE UNIQUE INDEX "CentreCapacity_shiftId_key" ON "CentreCapacity"("shiftId");

-- CreateIndex
CREATE UNIQUE INDEX "SeatAllocation_candidateId_key" ON "SeatAllocation"("candidateId");

-- CreateIndex
CREATE INDEX "SeatAllocation_centreId_shiftId_idx" ON "SeatAllocation"("centreId", "shiftId");

-- CreateIndex
CREATE INDEX "OutboxEvent_publishedAt_createdAt_idx" ON "OutboxEvent"("publishedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentConfirmation_eventId_key" ON "PaymentConfirmation"("eventId");

-- AddForeignKey
ALTER TABLE "CentreCapacity" ADD CONSTRAINT "CentreCapacity_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CentreCapacity" ADD CONSTRAINT "CentreCapacity_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "ExaminationShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExaminationShift" ADD CONSTRAINT "ExaminationShift_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "Centre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatAllocation" ADD CONSTRAINT "SeatAllocation_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "ExaminationShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Enforce seat counters at the database boundary as well as in allocation transactions.
ALTER TABLE "ExaminationShift"
  ADD CONSTRAINT "ExaminationShift_capacity_check"
  CHECK ("used" >= 0 AND "used" <= "capacity");
ALTER TABLE "ExaminationShift"
  ADD CONSTRAINT "ExaminationShift_ground_floor_capacity_check"
  CHECK ("groundFloorUsed" >= 0 AND "groundFloorUsed" <= "groundFloorCapacity");
