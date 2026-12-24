import "@typespec/http";

using TypeSpec.Http;

@service(#{ title: "Call Calendar" })
namespace CallCalendar;

model HealthStatus {
  status: "ok";
}

@route("/health")
@get
op health(): HealthStatus;

model EventType {
  id: string;
  title: string;
  description: string;
  durationMinutes: int32;
}

model CreateEventTypeRequest {
  @minLength(1)
  @maxLength(100)
  title: string;

  @maxLength(1000)
  description: string;

  @minValue(5)
  @maxValue(480)
  durationMinutes: int32;
}

model ValidationError {
  code: "validation_error";
  message: string;
}

model SlotConflict {
  code: "slot_conflict";
  message: string;
}

@route("/event-types")
@get
op listEventTypes(): EventType[];

model CreateEventTypeCreated {
  @statusCode statusCode: 201;
  @body body: EventType;
}

model CreateEventTypeInvalid {
  @statusCode statusCode: 400;
  @body body: ValidationError;
}

@route("/event-types")
@post
op createEventType(
  @body body: CreateEventTypeRequest,
): CreateEventTypeCreated | CreateEventTypeInvalid;

model GetEventTypeInvalid {
  @statusCode statusCode: 400;
  @body body: ValidationError;
}

@route("/event-types/{eventTypeId}")
@get
op getEventType(@path eventTypeId: string): EventType | GetEventTypeInvalid;

model Slot {
  start: offsetDateTime;
  end: offsetDateTime;
}

model ListSlotsInvalid {
  @statusCode statusCode: 400;
  @body body: ValidationError;
}

@route("/event-types/{eventTypeId}/slots")
@get
op listSlots(@path eventTypeId: string): Slot[] | ListSlotsInvalid;

model Booking {
  id: string;
  eventTypeId: string;
  start: offsetDateTime;
  end: offsetDateTime;
  guestName: string;
  guestEmail: string;
  guestNote: string;
}

model CreateBookingRequest {
  eventTypeId: string;
  start: offsetDateTime;
  guestName: string;
  guestEmail: string;
  guestNote?: string;
}

model CreateBookingCreated {
  @statusCode statusCode: 201;
  @body body: Booking;
}

model CreateBookingInvalid {
  @statusCode statusCode: 400;
  @body body: ValidationError;
}

model CreateBookingConflict {
  @statusCode statusCode: 409;
  @body body: SlotConflict;
}

@route("/bookings")
@post
op createBooking(
  @body body: CreateBookingRequest,
): CreateBookingCreated | CreateBookingInvalid | CreateBookingConflict;

model MeetingEventType {
  id: string;
  title: string;
  durationMinutes: int32;
}

model Meeting {
  ...Booking;
  eventType: MeetingEventType;
}

@route("/meetings")
@get
op listMeetings(): Meeting[];

