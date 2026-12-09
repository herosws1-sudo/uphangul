// @vitest-environment jsdom
import { paragraphText } from '@kword/doc-model';
import { err } from '@kword/shared';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createCommands } from '../commands';
import { ServicesContext } from '../context';
import { createSampleState } from '../sampleDocument';
import { createAppStore } from '../state/store';
import { createFakeAi, type FakeAi } from '../testing/fakeAi';
import { AiPanel } from './AiPanel';

afterEach(cleanup);

const setup = (ai: FakeAi = createFakeAi()) => {
  const commands = createCommands();
  if (!commands.ok) throw new Error(commands.error.message);
  const store = createAppStore(createSampleState());
  render(
    <ServicesContext.Provider value={{ store, commands: commands.value, ai }}>
      <AiPanel />
    </ServicesContext.Provider>,
  );
  return { store, ai };
};

const firstParagraph = (store: ReturnType<typeof createAppStore>) => {
  const b = store.getState().history.present.doc.sections[0]?.blocks[0];
  return b?.kind === 'paragraph' ? paragraphText(b) : '';
};

const selectWord = (store: ReturnType<typeof createAppStore>) =>
  act(() =>
    store.getState().setSelection({
      anchor: { section: 0, block: 0, offset: 0 },
      head: { section: 0, block: 0, offset: 6 },
    }),
  );

const requestButton = () => screen.getByRole('button', { name: 'Claude에게 요청' });

describe('AI panel', () => {
  it('explains that the browser preview cannot use Claude', () => {
    setup(createFakeAi({ available: false }));
    expect(screen.getByText('Claude는 데스크톱 앱에서 사용할 수 있습니다')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Claude에게 요청' })).toBeNull();
  });

  it('asks for a key and stores it', async () => {
    const { ai } = setup(createFakeAi({ key: 'none' }));
    const input = await screen.findByLabelText(/Claude API 키/);
    expect((requestButton() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: 'sk-test' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await screen.findByText(/자격 증명 저장소에 저장됨/);
    expect(ai.key).toBe('keychain');
  });

  it('sends nothing until the user consents to sharing document text', async () => {
    const { store, ai } = setup();
    await screen.findByText(/자격 증명 저장소에 저장됨/);
    selectWord(store);
    expect((requestButton() as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/문서 내용 전송에 동의해야/)).toBeTruthy();
    fireEvent.click(requestButton());
    expect(ai.requests).toHaveLength(0);
  });

  it('shows the exact request, previews the answer and replaces the selection undoably', async () => {
    const { store, ai } = setup();
    await screen.findByText(/자격 증명 저장소에 저장됨/);
    selectWord(store);
    fireEvent.click(screen.getByRole('checkbox', { name: /Claude API로 보내는 데 동의/ }));
    expect(screen.getByLabelText('요청 본문').textContent).toContain('<document>\nK-Word\n</document>');
    fireEvent.click(requestButton());
    await screen.findByRole('region', { name: 'Claude 제안' });
    expect(ai.requests).toHaveLength(1);
    expect(ai.requests[0]?.prompt).toContain('K-Word');
    expect(firstParagraph(store)).toBe('K-Word AI 시작하기'); // nothing applied yet
    fireEvent.click(screen.getByRole('button', { name: '선택 영역 바꾸기' }));
    expect(firstParagraph(store)).toBe('제안 문장 AI 시작하기');
    act(() => store.getState().undo());
    expect(firstParagraph(store)).toBe('K-Word AI 시작하기');
  });

  it('drafts without sending document text and inserts below the caret paragraph', async () => {
    const { store, ai } = setup();
    await screen.findByText(/자격 증명 저장소에 저장됨/);
    fireEvent.click(screen.getByRole('radio', { name: '초안 작성' }));
    expect(screen.queryByRole('checkbox', { name: /동의/ })).toBeNull();
    fireEvent.change(screen.getByLabelText(/무엇을 쓸까요/), { target: { value: '회의 안내문' } });
    fireEvent.click(requestButton());
    await screen.findByRole('region', { name: 'Claude 제안' });
    expect(ai.requests[0]?.prompt).not.toContain('K-Word AI 시작하기');
    fireEvent.click(screen.getByRole('button', { name: '커서 문단 아래에 삽입' }));
    const blocks = store.getState().history.present.doc.sections[0]?.blocks ?? [];
    const second = blocks[1];
    expect(second?.kind === 'paragraph' && paragraphText(second)).toBe('제안 문장');
  });

  it('blocks applying after the document changed', async () => {
    const { store } = setup();
    await screen.findByText(/자격 증명 저장소에 저장됨/);
    fireEvent.click(screen.getByRole('radio', { name: '초안 작성' }));
    fireEvent.change(screen.getByLabelText(/무엇을 쓸까요/), { target: { value: '인사말' } });
    fireEvent.click(requestButton());
    await screen.findByRole('region', { name: 'Claude 제안' });
    act(() => {
      store.getState().edit((s) => ({ ok: true, value: { ...s, doc: { ...s.doc } } }));
    });
    expect(screen.getByText(/요청 이후 문서가 바뀌어/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: '커서 문단 아래에 삽입' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('reports provider errors in Korean', async () => {
    const ai = createFakeAi();
    ai.answer = () => err('AI_REFUSED', 'declined');
    setup(ai);
    await screen.findByText(/자격 증명 저장소에 저장됨/);
    fireEvent.click(screen.getByRole('radio', { name: '초안 작성' }));
    fireEvent.change(screen.getByLabelText(/무엇을 쓸까요/), { target: { value: 'x' } });
    fireEvent.click(requestButton());
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('처리하지 않았습니다'));
  });
});
