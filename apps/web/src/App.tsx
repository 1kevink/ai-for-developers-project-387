import {
  createBooking,
  createEventType,
  getEventType,
  listEventTypes,
  listMeetings,
  listSlots,
  type Booking,
  type EventType,
  type Meeting,
  type Slot,
} from "@call-calendar/sdk";
import { type FormEvent, useEffect, useState } from "react";
import { Link, Route, Routes, useLocation, useNavigate, useParams } from "react-router";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function AppHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
        <Link to="/" className="font-heading text-base font-medium">
          Календарь звонков
        </Link>
        <nav>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            Главная
          </Link>
        </nav>
      </div>
    </header>
  );
}

function HomePage() {
  return (
    <main className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-16 md:grid-cols-2 md:items-center">
      <section className="flex flex-col items-start gap-5">
        <p className="text-sm text-muted-foreground">Запись на звонок</p>
        <h1 className="font-heading text-4xl font-medium tracking-tight">Календарь звонков</h1>
        <p className="max-w-md text-base text-muted-foreground">
          Выберите удобное время и запишитесь на звонок. Регистрация не нужна.
        </p>
        <Button asChild size="lg">
          <Link to="/booking">Записаться</Link>
        </Button>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Что доступно прямо сейчас</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Здесь будет доступное время для записи.</p>
        </CardContent>
      </Card>
    </main>
  );
}

function BookingPage() {
  const [eventTypes, setEventTypes] = useState<EventType[] | null>(null);

  useEffect(() => {
    void listEventTypes({ baseUrl: window.location.origin }).then(({ data, error }) => {
      if (error !== undefined || data === undefined) {
        return;
      }
      setEventTypes(data);
    });
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col items-start gap-5 px-6 py-16">
      <h1 className="font-heading text-4xl font-medium tracking-tight">Запись на звонок</h1>
      {eventTypes !== null && eventTypes.length === 0 ? (
        <p className="text-base text-muted-foreground">Запись пока недоступна.</p>
      ) : null}
      {eventTypes !== null && eventTypes.length > 0 ? (
        <ul className="grid w-full gap-4">
          {eventTypes.map((eventType) => (
            <li key={eventType.id}>
              <Link to={`/booking/${eventType.id}`} className="block">
                <Card>
                  <CardHeader>
                    <CardTitle>
                      <h2 className="font-heading text-base leading-snug font-medium">
                        {eventType.title}
                      </h2>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2">
                    <p className="text-muted-foreground">{eventType.description}</p>
                    <p>{eventType.durationMinutes} мин</p>
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <Button asChild variant="outline">
        <Link to="/">На главную</Link>
      </Button>
    </main>
  );
}

function formatMoscowTime(iso: string) {
  return iso.slice(11, 16);
}

function formatMoscowDate(iso: string) {
  return iso.slice(0, 10);
}

function slotLabel(slot: Slot) {
  return `${formatMoscowDate(slot.start)} ${formatMoscowTime(slot.start)}–${formatMoscowTime(slot.end)}`;
}

function SlotsPage() {
  const { eventTypeId } = useParams();
  const navigate = useNavigate();
  const [eventType, setEventType] = useState<EventType | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [selectedStart, setSelectedStart] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestNote, setGuestNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (eventTypeId === undefined) {
      return;
    }

    void (async () => {
      const typeResult = await getEventType({
        baseUrl: window.location.origin,
        path: { eventTypeId },
      });
      if (typeResult.error !== undefined || typeResult.data === undefined) {
        setNotFound(true);
        return;
      }

      setEventType(typeResult.data);

      const slotsResult = await listSlots({
        baseUrl: window.location.origin,
        path: { eventTypeId },
      });
      if (slotsResult.error !== undefined || slotsResult.data === undefined) {
        setSlots([]);
        return;
      }
      setSlots(slotsResult.data);
    })();
  }, [eventTypeId]);

  const canSubmit =
    selectedStart !== null &&
    guestName.trim().length > 0 &&
    guestEmail.trim().length > 0 &&
    !submitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (eventTypeId === undefined || selectedStart === null || eventType === null || !canSubmit) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    const { data, error } = await createBooking({
      baseUrl: window.location.origin,
      body: {
        eventTypeId,
        start: selectedStart,
        guestName,
        guestEmail,
        guestNote,
      },
    });

    if (error !== undefined || data === undefined) {
      setSubmitting(false);
      if (error?.code === "slot_conflict") {
        setErrorMessage(error.message.length > 0 ? error.message : "Это время уже занято.");
        const slotsResult = await listSlots({
          baseUrl: window.location.origin,
          path: { eventTypeId },
        });
        if (slotsResult.data !== undefined) {
          setSlots(slotsResult.data);
          if (
            selectedStart !== null &&
            !slotsResult.data.some((slot) => slot.start === selectedStart)
          ) {
            setSelectedStart(null);
          }
        }
        return;
      }
      setErrorMessage(error?.message ?? "Не удалось создать бронирование.");
      return;
    }

    navigate(`/booking/${eventTypeId}/confirmed`, {
      replace: true,
      state: { eventType, booking: data },
    });
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col items-start gap-5 px-6 py-16">
      {notFound ? <p className="text-base text-muted-foreground">Тип события не найден.</p> : null}
      {eventType !== null ? (
        <>
          <h1 className="font-heading text-4xl font-medium tracking-tight">{eventType.title}</h1>
          <p className="text-muted-foreground">{eventType.description}</p>
          {slots !== null && slots.length === 0 ? (
            <p className="text-base text-muted-foreground">Свободных слотов нет.</p>
          ) : null}
          {errorMessage !== null ? (
            <p className="text-sm text-destructive">{errorMessage}</p>
          ) : null}
          {slots !== null && slots.length > 0 ? (
            <form
              className="grid w-full max-w-md gap-4"
              onSubmit={(event) => void handleSubmit(event)}
            >
              <ul className="grid w-full gap-2">
                {slots.map((slot) => (
                  <li key={slot.start}>
                    <Button
                      type="button"
                      variant={selectedStart === slot.start ? "default" : "outline"}
                      onClick={() => setSelectedStart(slot.start)}
                    >
                      {slotLabel(slot)}
                    </Button>
                  </li>
                ))}
              </ul>
              <label className="grid gap-1 text-sm">
                Имя
                <input
                  className="rounded-lg border border-input bg-background px-2.5 py-1.5"
                  value={guestName}
                  onChange={(event) => setGuestName(event.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                Email
                <input
                  className="rounded-lg border border-input bg-background px-2.5 py-1.5"
                  value={guestEmail}
                  onChange={(event) => setGuestEmail(event.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                Заметка
                <textarea
                  className="min-h-24 rounded-lg border border-input bg-background px-2.5 py-1.5"
                  value={guestNote}
                  onChange={(event) => setGuestNote(event.target.value)}
                />
              </label>
              <Button type="submit" disabled={!canSubmit}>
                Записаться
              </Button>
            </form>
          ) : null}
        </>
      ) : null}
      <Button asChild variant="outline">
        <Link to="/booking">К типам событий</Link>
      </Button>
    </main>
  );
}

type ConfirmationState = {
  eventType: EventType;
  booking: Booking;
};

function isConfirmationState(value: unknown): value is ConfirmationState {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const candidate = value as ConfirmationState;
  return (
    candidate.eventType !== undefined &&
    typeof candidate.eventType.title === "string" &&
    candidate.booking !== undefined &&
    typeof candidate.booking.start === "string" &&
    typeof candidate.booking.end === "string" &&
    typeof candidate.booking.guestName === "string" &&
    typeof candidate.booking.guestNote === "string"
  );
}

function ConfirmationPage() {
  const location = useLocation();
  const state = isConfirmationState(location.state) ? location.state : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col items-start gap-5 px-6 py-16">
      <h1 className="font-heading text-4xl font-medium tracking-tight">Бронирование создано</h1>
      {state !== null ? (
        <>
          <p>{state.eventType.title}</p>
          <p>
            {`${formatMoscowDate(state.booking.start)} ${formatMoscowTime(state.booking.start)}–${formatMoscowTime(state.booking.end)}`}
          </p>
          <p>{state.booking.guestName}</p>
          {state.booking.guestNote.length > 0 ? (
            <p className="text-muted-foreground">{state.booking.guestNote}</p>
          ) : null}
        </>
      ) : null}
      <Button asChild variant="outline">
        <Link to="/">На главную</Link>
      </Button>
    </main>
  );
}

function OwnerEventTypesPage() {
  const [eventTypes, setEventTypes] = useState<EventType[] | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    void listEventTypes({ baseUrl: window.location.origin }).then(({ data, error }) => {
      if (error !== undefined || data === undefined) {
        return;
      }
      setEventTypes(data);
    });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const { data, error } = await createEventType({
      baseUrl: window.location.origin,
      body: {
        title,
        description,
        durationMinutes: Number(durationMinutes),
      },
    });

    if (error !== undefined || data === undefined) {
      setErrorMessage(error?.message ?? "Не удалось создать тип события.");
      return;
    }

    setTitle("");
    setDescription("");
    setDurationMinutes("");
    setEventTypes((current) => [...(current ?? []), data]);
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col items-start gap-8 px-6 py-16">
      <h1 className="font-heading text-4xl font-medium tracking-tight">Типы событий</h1>
      <form className="grid w-full max-w-md gap-4" onSubmit={(event) => void handleSubmit(event)}>
        <label className="grid gap-1 text-sm">
          Название
          <input
            className="rounded-lg border border-input bg-background px-2.5 py-1.5"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Описание
          <textarea
            className="min-h-24 rounded-lg border border-input bg-background px-2.5 py-1.5"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Длительность
          <input
            className="rounded-lg border border-input bg-background px-2.5 py-1.5"
            inputMode="numeric"
            value={durationMinutes}
            onChange={(event) => setDurationMinutes(event.target.value)}
          />
        </label>
        {errorMessage !== null ? <p className="text-sm text-destructive">{errorMessage}</p> : null}
        <Button type="submit">Создать тип события</Button>
      </form>
      {eventTypes !== null && eventTypes.length > 0 ? (
        <ul className="grid w-full gap-4">
          {eventTypes.map((eventType) => (
            <li key={eventType.id}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 className="font-heading text-base leading-snug font-medium">
                      {eventType.title}
                    </h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <p className="text-muted-foreground">{eventType.description}</p>
                  <p>{eventType.durationMinutes} мин</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}

function OwnerMeetingsPage() {
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);

  useEffect(() => {
    void listMeetings({ baseUrl: window.location.origin }).then(({ data, error }) => {
      if (error !== undefined || data === undefined) {
        return;
      }
      setMeetings(data);
    });
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col items-start gap-8 px-6 py-16">
      <h1 className="font-heading text-4xl font-medium tracking-tight">Встречи</h1>
      {meetings !== null && meetings.length === 0 ? (
        <p className="text-base text-muted-foreground">Предстоящих встреч нет.</p>
      ) : null}
      {meetings !== null && meetings.length > 0 ? (
        <ul className="grid w-full gap-4">
          {meetings.map((meeting) => (
            <li key={meeting.id}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 className="font-heading text-base leading-snug font-medium">
                      {meeting.eventType.title}
                    </h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <p>
                    {`${formatMoscowDate(meeting.start)} ${formatMoscowTime(meeting.start)}–${formatMoscowTime(meeting.end)}`}
                  </p>
                  <p>{meeting.eventType.durationMinutes} мин</p>
                  <p>{meeting.guestName}</p>
                  <p>{meeting.guestEmail}</p>
                  {meeting.guestNote.length > 0 ? (
                    <p className="text-muted-foreground">{meeting.guestNote}</p>
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}

function App() {
  return (
    <div className="min-h-svh bg-background">
      <AppHeader />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/booking" element={<BookingPage />} />
        <Route path="/booking/:eventTypeId/confirmed" element={<ConfirmationPage />} />
        <Route path="/booking/:eventTypeId" element={<SlotsPage />} />
        <Route path="/owner/event-types" element={<OwnerEventTypesPage />} />
        <Route path="/owner/meetings" element={<OwnerMeetingsPage />} />
      </Routes>
    </div>
  );
}

export default App;
