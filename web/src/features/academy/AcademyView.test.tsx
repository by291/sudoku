import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ROUTES } from '@/app/routes';
import { RECORDS_STORE_KEY, usePreferencesStore, useRecordsStore } from '@/stores';
import { AcademyHubView } from './AcademyHubView';
import { LessonDetailView } from './LessonDetailView';
import { ACADEMY_LESSONS } from './data';
import { ACADEMY_CATALOG } from './data/catalog';
import { loadLessonById, resetLessonLoaderCache } from './data/loader';
import type { TechniqueLesson } from './data/types';

function LessonIdProbe() {
  const { lessonId } = useParams();
  return <div data-testid="lesson-route">{lessonId}</div>;
}

describe('AcademyHubView & LessonDetailView (two-page curriculum map + lazy tier loading)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetLessonLoaderCache();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
  });

  it('renders all 23 lessons across 5 tiers in the Hub and navigates directly to lesson routes', async () => {
    render(
      <MemoryRouter initialEntries={[ROUTES.academy]}>
        <Routes>
          <Route path={ROUTES.home} element={<div>HOME_ROUTE</div>} />
          <Route path={ROUTES.academy} element={<AcademyHubView />} />
          <Route path="/academy/:lessonId" element={<LessonIdProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    // Flush Ark UI SegmentGroup's initial Zag.js microtask state sync cleanly inside act.
    await act(async () => {});

    expect(screen.getByRole('heading', { name: '入门基础' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '进阶必备' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '高手进阶' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '大师之路' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '变体专项' })).toBeInTheDocument();

    // Hub tier filter uses accessible radiogroup semantics (never orphaned `role="tab"`).
    expect(screen.getByRole('radiogroup', { name: '按阶段筛选' })).toBeInTheDocument();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);

    const progressBar = screen.getByRole('progressbar', { name: /已完成/ });
    expect(progressBar).toHaveAttribute('aria-valuemax', String(ACADEMY_CATALOG.length));

    const motifs = document.querySelectorAll('.lesson-motif-svg g');
    expect(motifs.length).toBe(ACADEMY_CATALOG.length);

    // Filtering by tier hides unrelated tier headings cleanly.
    fireEvent.click(screen.getByText('变体'));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '入门基础' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: '变体专项' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('全部'));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '大师之路' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /XY-Chain/ }));
    expect(screen.getByTestId('lesson-route')).toHaveTextContent('xy-chain');
  });

  it('renders variant-specific board overlays (Killer cages and Diagonal axes) in LessonDetailView', async () => {
    const r1 = render(
      <MemoryRouter initialEntries={[ROUTES.lesson('killer-rule-of-45')]}>
        <Routes>
          <Route path={ROUTES.academy} element={<div>ACADEMY_HUB</div>} />
          <Route path="/academy/:lessonId" element={<LessonDetailView />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('杀手数独')).toBeInTheDocument();
    expect(await screen.findByTestId('killer-cage-0')).toBeInTheDocument();
    r1.unmount();

    render(
      <MemoryRouter initialEntries={[ROUTES.lesson('diagonal-hidden-single')]}>
        <Routes>
          <Route path={ROUTES.academy} element={<div>ACADEMY_HUB</div>} />
          <Route path="/academy/:lessonId" element={<LessonDetailView />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('对角线数独')).toBeInTheDocument();
    expect(await screen.findByTestId('diagonal-axes')).toBeInTheDocument();
  });

  it('steps through lesson playback, evaluates practice drills, and supports prev/next navigation', async () => {
    const pointingLesson = ACADEMY_LESSONS[3];
    const claimingLesson = ACADEMY_LESSONS[4];

    render(
      <MemoryRouter initialEntries={[ROUTES.lesson(pointingLesson.id)]}>
        <Routes>
          <Route path={ROUTES.academy} element={<div>ACADEMY_HUB</div>} />
          <Route path="/academy/:lessonId" element={<LessonDetailView />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('tabpanel', { name: /图解/ })).toBeInTheDocument();
    expect(await screen.findByText(pointingLesson.steps[0].explanation)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /下一步/ }));
    expect(screen.getByText(pointingLesson.steps[1].explanation)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重置演示' }));
    expect(screen.getByText(pointingLesson.steps[0].explanation)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /练习/ }));
    expect(await screen.findByRole('tabpanel', { name: /练习/ })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('tabpanel', { name: /图解/ })).not.toBeInTheDocument();
    });

    const wrongCand = await screen.findByTestId('cand-0-1');
    fireEvent.click(wrongCand);
    expect(screen.getByText(/不是可删项/)).toBeInTheDocument();

    const target = pointingLesson.drill.targets[0];
    fireEvent.click(screen.getByTestId(`cand-${target.cell}-${target.digit}`));
    expect(screen.getByText(pointingLesson.drill.successExplanation)).toBeInTheDocument();
    expect(useRecordsStore.getState().completedLessons).toContain(pointingLesson.id);
    expect(localStorage.getItem(RECORDS_STORE_KEY)).toContain(pointingLesson.id);

    // Clicking next lesson navigates directly to the next lesson route and resets to demo tabpanel.
    fireEvent.click(screen.getByRole('button', { name: claimingLesson.name }));
    expect(await screen.findByRole('heading', { name: claimingLesson.name })).toBeInTheDocument();
    expect(screen.getByRole('tabpanel', { name: /图解/ })).toBeInTheDocument();
    expect(await screen.findByText(claimingLesson.steps[0].explanation)).toBeInTheDocument();
  });

  it('falls back to the first lesson on unknown :lessonId and renders cached lessons synchronously without flicker', async () => {
    const firstLesson = ACADEMY_LESSONS[0];

    // Unknown route parameter falls back cleanly to ACADEMY_CATALOG[0].
    const r1 = render(
      <MemoryRouter initialEntries={[ROUTES.lesson('unknown-technique')]}>
        <Routes>
          <Route path={ROUTES.academy} element={<div>ACADEMY_HUB</div>} />
          <Route path="/academy/:lessonId" element={<LessonDetailView />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: firstLesson.name })).toBeInTheDocument();
    expect(await screen.findByText(firstLesson.steps[0].explanation)).toBeInTheDocument();
    r1.unmount();

    // Second lesson in the already-loaded beginner tier renders synchronously with zero loading state.
    const secondLesson = ACADEMY_LESSONS[1];
    await loadLessonById(secondLesson.id);

    render(
      <MemoryRouter initialEntries={[ROUTES.lesson(secondLesson.id)]}>
        <Routes>
          <Route path={ROUTES.academy} element={<div>ACADEMY_HUB</div>} />
          <Route path="/academy/:lessonId" element={<LessonDetailView />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText(/课程加载中/)).not.toBeInTheDocument();
    expect(screen.getByText(secondLesson.steps[0].explanation)).toBeInTheDocument();
    // Flush Ark UI Tabs' initial Zag.js microtask cleanly before unmount.
    await act(async () => {});
  });

  it('ignores stale lesson resolutions on rapid navigation and recovers cleanly via retry after a load error', async () => {
    const lessonA = ACADEMY_LESSONS[0];
    const lessonB = ACADEMY_LESSONS[1];

    let resolveA!: (lesson: TechniqueLesson | null) => void;
    const loadLesson = vi
      .fn<(id: string) => Promise<TechniqueLesson | null>>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveA = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(lessonB);

    render(
      <MemoryRouter initialEntries={[ROUTES.lesson(lessonA.id)]}>
        <Routes>
          <Route path={ROUTES.academy} element={<div>ACADEMY_HUB</div>} />
          <Route path="/academy/:lessonId" element={<LessonDetailView loadLesson={loadLesson} />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/课程加载中/)).toBeInTheDocument();

    // Navigate rapidly to lesson B while lesson A is still in flight; lesson B's first load fails.
    fireEvent.click(screen.getByRole('button', { name: lessonB.name }));
    expect(await screen.findByRole('button', { name: '重试' })).toBeInTheDocument();

    // Stale resolution from lesson A must be ignored and never overwrite lesson B's error/state.
    await act(async () => {
      resolveA(lessonA);
      await Promise.resolve();
    });
    expect(screen.queryByText(lessonA.steps[0].explanation)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument();

    // Clicking Retry reloads lesson B cleanly.
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText(lessonB.steps[0].explanation)).toBeInTheDocument();
    expect(loadLesson.mock.calls.map(([id]) => id)).toEqual([lessonA.id, lessonB.id, lessonB.id]);
  });
});
