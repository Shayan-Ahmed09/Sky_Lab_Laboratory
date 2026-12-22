import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  ChevronRight,
  CircleSlash,
  Clock3,
  Edit3,
  FlaskConical,
  FolderTree,
  Layers,
  Plus,
  Power,
  Search,
  Sparkles,
  TestTube2,
  Trash2,
  Utensils,
} from 'lucide-react';
import { api, type TestInput } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState, ErrorState, SkeletonGrid, SkeletonTable } from '@/components/ui/Feedback';
import { cn, formatCurrency } from '@/lib/utils';
import type { LabTest, TestCategory } from '@/types';

const SAMPLE_TYPES = ['Blood', 'Urine', 'Stool', 'Swab', 'Other'];

type TestForm = {
  testCode: string;
  name: string;
  categoryId: string;
  description: string;
  purpose: string;
  sampleType: string;
  preparationInstructions: string;
  fastingRequired: boolean;
  fastingHours: string;
  turnaroundHours: string;
  price: string;
  disclaimer: string;
  isActive: boolean;
};

const emptyTestForm: TestForm = {
  testCode: '',
  name: '',
  categoryId: '',
  description: '',
  purpose: '',
  sampleType: 'Blood',
  preparationInstructions: '',
  fastingRequired: false,
  fastingHours: '',
  turnaroundHours: '24',
  price: '',
  disclaimer: '',
  isActive: true,
};

type CategoryForm = { name: string; description: string; sortOrder: string; isActive: boolean };
const emptyCategoryForm: CategoryForm = { name: '', description: '', sortOrder: '0', isActive: true };

export default function AdminTestsPage() {
  const [tab, setTab] = useState<'tests' | 'categories'>('tests');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [testModal, setTestModal] = useState<{ open: boolean; test: LabTest | null }>({ open: false, test: null });
  const [categoryModal, setCategoryModal] = useState<{ open: boolean; category: TestCategory | null }>({ open: false, category: null });
  const [testForm, setTestForm] = useState<TestForm>(emptyTestForm);
  const [categoryForm, setCategoryForm] = useState<CategoryForm>(emptyCategoryForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LabTest | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();

  const testsQuery = useQuery({ queryKey: ['admin', 'tests'], queryFn: () => api.admin.tests.list() });
  const categories = testsQuery.data?.categories ?? [];
  const tests = testsQuery.data?.tests ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'tests'] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'tests'] });
    void queryClient.invalidateQueries({ queryKey: ['public', 'categories'] });
  };

  const openCreateTest = () => {
    setFormError(null);
    setTestForm({ ...emptyTestForm, categoryId: categories[0]?.id ?? '', sampleType: 'Blood' });
    setTestModal({ open: true, test: null });
  };

  const openEditTest = (test: LabTest) => {
    setFormError(null);
    setTestForm({
      testCode: test.test_code,
      name: test.name,
      categoryId: test.category_id,
      description: test.description,
      purpose: test.purpose ?? '',
      sampleType: test.sample_type,
      preparationInstructions: test.preparation_instructions ?? '',
      fastingRequired: test.fasting_required,
      fastingHours: test.fasting_hours?.toString() ?? '',
      turnaroundHours: String(test.turnaround_hours),
      price: test.price?.toString() ?? '',
      disclaimer: test.disclaimer ?? '',
      isActive: test.is_active,
    });
    setTestModal({ open: true, test });
  };

  const openCreateCategory = () => {
    setFormError(null);
    setCategoryForm(emptyCategoryForm);
    setCategoryModal({ open: true, category: null });
  };

  const openEditCategory = (category: TestCategory) => {
    setFormError(null);
    setCategoryForm({
      name: category.name,
      description: category.description ?? '',
      sortOrder: String(category.sort_order),
      isActive: category.is_active,
    });
    setCategoryModal({ open: true, category });
  };

  const buildTestInput = (): TestInput => ({
    testCode: testForm.testCode.trim(),
    name: testForm.name.trim(),
    categoryId: testForm.categoryId,
    description: testForm.description.trim(),
    purpose: testForm.purpose.trim() || undefined,
    sampleType: testForm.sampleType,
    preparationInstructions: testForm.preparationInstructions.trim() || undefined,
    fastingRequired: testForm.fastingRequired,
    fastingHours: testForm.fastingRequired ? Number(testForm.fastingHours) : null,
    turnaroundHours: Number(testForm.turnaroundHours),
    price: testForm.price.trim() === '' ? null : Number(testForm.price),
    disclaimer: testForm.disclaimer.trim() || undefined,
    isActive: testForm.isActive,
  });

  const validateTest = (input: TestInput): string | null => {
    if (input.testCode.length < 2) return 'Enter a test code (at least 2 characters).';
    if (!/^[A-Za-z0-9-]+$/.test(input.testCode)) return 'Test codes may contain letters, numbers and hyphens only.';
    if (input.name.length < 2) return 'Enter the test name.';
    if (!input.categoryId) return 'Select a category.';
    if (input.description.length < 10) return 'Add a short description (at least 10 characters).';
    if (testForm.fastingRequired && !(Number(testForm.fastingHours) > 0)) return 'Enter the fasting duration in hours.';
    if (!Number.isFinite(input.turnaroundHours) || input.turnaroundHours < 0) return 'Enter a valid turnaround time.';
    if (input.price !== null && input.price !== undefined && input.price < 0) return 'Price cannot be negative.';
    return null;
  };

  const saveTest = useMutation({
    mutationFn: async () => {
      const input = buildTestInput();
      const problem = validateTest(input);
      if (problem) throw new Error(problem);
      if (testModal.test) return api.admin.tests.update(testModal.test.id, input);
      return api.admin.tests.create(input);
    },
    onSuccess: () => {
      toast.success(testModal.test ? 'Test updated' : 'Test created');
      setTestModal({ open: false, test: null });
      invalidate();
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : 'The test could not be saved.'),
  });

  const toggleTest = useMutation({
    mutationFn: (test: LabTest) => api.admin.tests.setStatus(test.id, !test.is_active),
    onSuccess: (_, test) => {
      toast.success(test.is_active ? 'Test withdrawn from catalogue' : 'Test made available');
      invalidate();
    },
    onError: (error) => toast.error('Could not update test', error instanceof Error ? error.message : undefined),
  });

  const deleteTest = useMutation({
    mutationFn: (test: LabTest) => api.admin.tests.remove(test.id),
    onSuccess: (_, test) => {
      toast.success('Test deleted', `${test.name} was removed from the catalogue.`);
      setDeleteTarget(null);
      setDeleteError(null);
      invalidate();
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : 'The test could not be deleted.';
      setDeleteError(message);
      toast.error('Could not delete test', message);
    },
  });

  const saveCategory = useMutation({
    mutationFn: async () => {
      const name = categoryForm.name.trim();
      if (name.length < 2) throw new Error('Enter a category name.');
      if (categoryModal.category) {
        return api.admin.tests.updateCategory(categoryModal.category.id, {
          name,
          description: categoryForm.description.trim(),
          sortOrder: Number(categoryForm.sortOrder) || 0,
          isActive: categoryForm.isActive,
        });
      }
      return api.admin.tests.createCategory({
        name,
        description: categoryForm.description.trim(),
        sortOrder: Number(categoryForm.sortOrder) || 0,
      });
    },
    onSuccess: () => {
      toast.success(categoryModal.category ? 'Category updated' : 'Category created');
      setCategoryModal({ open: false, category: null });
      invalidate();
    },
    onError: (error) => setFormError(error instanceof Error ? error.message : 'The category could not be saved.'),
  });

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return tests.filter((test) => {
      if (categoryFilter && test.category_id !== categoryFilter) return false;
      if (!needle) return true;
      return (
        test.name.toLowerCase().includes(needle) ||
        test.test_code.toLowerCase().includes(needle) ||
        test.category_name.toLowerCase().includes(needle)
      );
    });
  }, [tests, search, categoryFilter]);

  const activeCount = tests.filter((test) => test.is_active).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Catalogue</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Tests & categories</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Manage the tests patients can book, their preparation rules and the catalogue structure.
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'tests' ? (
            <Button onClick={openCreateTest} leftIcon={<Plus className="h-4 w-4" />}>New test</Button>
          ) : (
            <Button onClick={openCreateCategory} leftIcon={<Plus className="h-4 w-4" />}>New category</Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-navy-200 bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setTab('tests')}
            className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11.5px] font-semibold transition', tab === 'tests' ? 'tab-active' : 'text-navy-500 hover:text-navy-900')}
          >
            <FlaskConical className="h-3.5 w-3.5" /> Tests <span className="opacity-60">{tests.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11.5px] font-semibold transition', tab === 'categories' ? 'tab-active' : 'text-navy-500 hover:text-navy-900')}
          >
            <FolderTree className="h-3.5 w-3.5" /> Categories <span className="opacity-60">{categories.length}</span>
          </button>
        </div>
        <span className="text-[10.5px] text-navy-400">{activeCount} of {tests.length} tests available to patients</span>
      </div>

      {testsQuery.isError ? (
        <ErrorState title="Catalogue could not be loaded" message={(testsQuery.error as Error)?.message} onRetry={() => void testsQuery.refetch()} />
      ) : tab === 'tests' ? (
        <div className="surface overflow-hidden">
          <div className="grid gap-3 border-b border-navy-100 p-4 sm:grid-cols-[1fr_220px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-300" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tests by name or code…"
                className="input h-9 pl-9 text-[12px]"
                aria-label="Search tests"
              />
            </div>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="input h-9 text-[12px]" aria-label="Filter by category">
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </div>

          {testsQuery.isLoading ? (
            <SkeletonTable rows={6} columns={6} label="Loading the test catalogue…" />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="h-6 w-6" />}
              title="No tests match these filters"
              description={tests.length === 0 ? 'Create your first test to make it available to patients.' : 'Try a different search term or category.'}
              action={tests.length === 0 ? <Button onClick={openCreateTest} leftIcon={<Plus className="h-4 w-4" />}>Create a test</Button> : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Test</th>
                    <th>Category</th>
                    <th>Sample</th>
                    <th>Turnaround</th>
                    <th>Price</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((test) => (
                    <FragmentRow
                      key={test.id}
                      test={test}
                      expanded={expanded === test.id}
                      onExpand={() => setExpanded(expanded === test.id ? null : test.id)}
                      onEdit={() => openEditTest(test)}
                      onToggle={() => toggleTest.mutate(test)}
                      onDelete={() => {
                        setDeleteError(null);
                        setDeleteTarget(test);
                      }}
                      toggling={toggleTest.isPending && toggleTest.variables?.id === test.id}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : testsQuery.isLoading ? (
        <div className="surface overflow-hidden">
          <SkeletonGrid count={6} itemClassName="h-36" label="Loading categories…" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((category, index) => (
            <motion.div
              key={category.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className="surface p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Layers className="h-5 w-5" />
                </span>
                <div className="flex items-center gap-1">
                  {!category.is_active && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-navy-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-navy-500">
                      <CircleSlash className="h-2.5 w-2.5" /> Hidden
                    </span>
                  )}
                  <button type="button" onClick={() => openEditCategory(category)} className="rounded-lg p-1.5 text-navy-400 transition hover:bg-navy-50 hover:text-navy-800" aria-label={`Edit ${category.name}`}>
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-3 text-[13.5px] font-semibold text-navy-900">{category.name}</p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-navy-400">{category.description || 'No description provided.'}</p>
              <div className="mt-3 flex items-center justify-between border-t border-navy-100 pt-2.5">
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-navy-500">
                  <FlaskConical className="h-3 w-3 text-navy-300" /> {category.test_count} test{category.test_count === 1 ? '' : 's'}
                </span>
                <span className="text-[10px] text-navy-300">Order {category.sort_order}</span>
              </div>
            </motion.div>
          ))}
          {!testsQuery.isLoading && categories.length === 0 && (
            <div className="sm:col-span-2 xl:col-span-3 surface">
              <EmptyState
                icon={<FolderTree className="h-6 w-6" />}
                title="No categories yet"
                description="Categories group your tests in the public catalogue."
                action={<Button onClick={openCreateCategory} leftIcon={<Plus className="h-4 w-4" />}>Create a category</Button>}
              />
            </div>
          )}
        </div>
      )}

      {/* Test editor */}
      <Modal
        open={testModal.open}
        onClose={() => setTestModal({ open: false, test: null })}
        title={testModal.test ? 'Edit test' : 'Create test'}
        description="Changes are reflected in the public catalogue immediately."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setTestModal({ open: false, test: null })}>Cancel</Button>
            <Button variant="secondary" loading={saveTest.isPending} loadingText="Saving test…" onClick={() => saveTest.mutate()} leftIcon={<Check className="h-4 w-4" />}>
              {testModal.test ? 'Save changes' : 'Create test'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{formError}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Test code" required value={testForm.testCode} onChange={(event) => setTestForm({ ...testForm, testCode: event.target.value.toUpperCase() })} placeholder="e.g. CBC-01" />
            <Input label="Test name" required value={testForm.name} onChange={(event) => setTestForm({ ...testForm, name: event.target.value })} placeholder="e.g. Complete Blood Count" />
            <Select label="Category" required value={testForm.categoryId} onChange={(event) => setTestForm({ ...testForm, categoryId: event.target.value })}>
              <option value="">Select a category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </Select>
            <Select label="Sample type" required value={testForm.sampleType} onChange={(event) => setTestForm({ ...testForm, sampleType: event.target.value })}>
              {SAMPLE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </Select>
          </div>
          <Textarea label="Description" required value={testForm.description} maxLength={2000} onChange={(event) => setTestForm({ ...testForm, description: event.target.value })} placeholder="What the test measures and why it is ordered…" />
          <Textarea label="Purpose" value={testForm.purpose} maxLength={2000} onChange={(event) => setTestForm({ ...testForm, purpose: event.target.value })} placeholder="Optional clinical purpose shown on the test page." />
          <Textarea label="Preparation instructions" value={testForm.preparationInstructions} maxLength={3000} onChange={(event) => setTestForm({ ...testForm, preparationInstructions: event.target.value })} placeholder="e.g. Fast for 8–12 hours; water is allowed." />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Turnaround (hours)" type="number" min={0} required value={testForm.turnaroundHours} onChange={(event) => setTestForm({ ...testForm, turnaroundHours: event.target.value })} />
            <Input label="Price (PKR)" type="number" min={0} value={testForm.price} onChange={(event) => setTestForm({ ...testForm, price: event.target.value })} placeholder="Optional" />
            <div>
              <p className="label">Fasting</p>
              <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-surface px-3">
                <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={testForm.fastingRequired} onChange={(event) => setTestForm({ ...testForm, fastingRequired: event.target.checked })} />
                <Utensils className="h-3.5 w-3.5 text-amber-500" />
                <span className="text-[12px] font-medium text-navy-700">Required</span>
              </label>
            </div>
          </div>
          {testForm.fastingRequired && (
            <Input label="Fasting duration (hours)" type="number" min={0} max={48} required value={testForm.fastingHours} onChange={(event) => setTestForm({ ...testForm, fastingHours: event.target.value })} />
          )}
          <Textarea label="Disclaimer" value={testForm.disclaimer} maxLength={2000} onChange={(event) => setTestForm({ ...testForm, disclaimer: event.target.value })} placeholder="Optional test-specific disclaimer." />
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-panel px-3 py-2.5">
            <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={testForm.isActive} onChange={(event) => setTestForm({ ...testForm, isActive: event.target.checked })} />
            <span className="text-[12px] font-medium text-navy-700">Available for new bookings</span>
          </label>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteTest.isPending) setDeleteTarget(null);
        }}
        title="Delete test"
        description="This permanently removes the test from the catalogue. Tests used by existing bookings cannot be deleted — hide them instead to preserve booking history."
        footer={
          <>
            <Button variant="outline" disabled={deleteTest.isPending} onClick={() => setDeleteTarget(null)}>
              Keep test
            </Button>
            <Button
              variant="danger"
              loading={deleteTest.isPending}
              loadingText="Deleting test…"
              disabled={!deleteTarget}
              onClick={() => deleteTarget && deleteTest.mutate(deleteTarget)}
              leftIcon={<Trash2 className="h-4 w-4" />}
            >
              Delete test
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {deleteTarget && (
            <div className="rounded-xl border border-navy-100 bg-panel p-3.5">
              <p className="text-[12.5px] font-semibold text-navy-900">{deleteTarget.name}</p>
              <p className="mt-0.5 font-mono text-[10px] font-semibold text-navy-400">{deleteTarget.test_code} · {deleteTarget.category_name}</p>
            </div>
          )}
          {deleteError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] leading-relaxed text-rose-700">
              {deleteError}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-navy-500">
            Prefer <strong className="font-semibold text-navy-700">hide</strong> for tests that were ever booked. Deletion is
            only allowed when no booking references the test.
          </p>
        </div>
      </Modal>

      {/* Category editor */}
      <Modal
        open={categoryModal.open}
        onClose={() => setCategoryModal({ open: false, category: null })}
        title={categoryModal.category ? 'Edit category' : 'Create category'}
        footer={
          <>
            <Button variant="outline" onClick={() => setCategoryModal({ open: false, category: null })}>Cancel</Button>
            <Button variant="secondary" loading={saveCategory.isPending} loadingText="Saving category…" onClick={() => saveCategory.mutate()}>
              {categoryModal.category ? 'Save changes' : 'Create category'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{formError}</p>}
          <Input label="Category name" required value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} placeholder="e.g. Haematology" />
          <Textarea label="Description" value={categoryForm.description} maxLength={500} onChange={(event) => setCategoryForm({ ...categoryForm, description: event.target.value })} placeholder="Short description for the catalogue." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Sort order" type="number" min={0} value={categoryForm.sortOrder} onChange={(event) => setCategoryForm({ ...categoryForm, sortOrder: event.target.value })} />
            <div>
              <p className="label">Visibility</p>
              <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-surface px-3">
                <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={categoryForm.isActive} onChange={(event) => setCategoryForm({ ...categoryForm, isActive: event.target.checked })} />
                <span className="text-[12px] font-medium text-navy-700">Visible in catalogue</span>
              </label>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function FragmentRow({
  test,
  expanded,
  onExpand,
  onEdit,
  onToggle,
  onDelete,
  toggling,
}: {
  test: LabTest;
  expanded: boolean;
  onExpand: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  toggling: boolean;
}) {
  return (
    <>
      <tr className="cursor-pointer" onClick={onExpand}>
        <td>
          <div className="flex items-center gap-2">
            <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-navy-300 transition', expanded && 'rotate-90')} />
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-semibold text-navy-900">{test.name}</p>
              <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wide text-navy-400">{test.test_code}</p>
            </div>
          </div>
        </td>
        <td className="text-[11.5px] text-navy-500">{test.category_name}</td>
        <td>
          <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-medium text-navy-600">
            <TestTube2 className="h-2.5 w-2.5" /> {test.sample_type}
          </span>
        </td>
        <td className="whitespace-nowrap text-[11.5px] text-navy-500">
          <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3 text-navy-300" /> {test.turnaround_hours < 24 ? `${test.turnaround_hours}h` : `${Math.round(test.turnaround_hours / 24)}d`}</span>
        </td>
        <td className="text-[11.5px] font-semibold text-navy-700">{test.price === null ? '—' : formatCurrency(test.price)}</td>
        <td>
          <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider', test.is_active ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-navy-100 text-navy-500')}>
            <span className={cn('h-1.5 w-1.5 rounded-full', test.is_active ? 'bg-emerald-500' : 'bg-navy-400')} />
            {test.is_active ? 'Active' : 'Hidden'}
          </span>
        </td>
        <td className="text-right">
          <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
            <button type="button" onClick={onEdit} className="rounded-lg p-1.5 text-navy-400 transition hover:bg-navy-50 hover:text-navy-800" aria-label={`Edit ${test.name}`}>
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggle}
              disabled={toggling}
              className={cn('rounded-lg p-1.5 transition', test.is_active ? 'text-rose-400 hover:bg-rose-50 hover:text-rose-600' : 'text-emerald-500 hover:bg-emerald-50 hover:text-emerald-700')}
              aria-label={test.is_active ? `Hide ${test.name}` : `Activate ${test.name}`}
            >
              <Power className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="rounded-lg p-1.5 text-navy-300 transition hover:bg-rose-50 hover:text-rose-600"
              aria-label={`Delete ${test.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={7} className="bg-panel px-5 py-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-navy-400"><BookOpen className="h-3 w-3" /> Description</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-navy-600">{test.description}</p>
                {test.purpose && (
                  <>
                    <p className="mt-3 flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-navy-400"><Sparkles className="h-3 w-3" /> Purpose</p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-navy-600">{test.purpose}</p>
                  </>
                )}
                {test.disclaimer && (
                  <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">{test.disclaimer}</p>
                )}
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-navy-400"><Utensils className="h-3 w-3" /> Preparation</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-navy-600">{test.preparation_instructions || 'No special preparation instructions.'}</p>
                {test.fasting_required && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[9.5px] font-bold text-amber-800">
                    Fasting{test.fasting_hours ? ` · ${test.fasting_hours} hours` : ''}
                  </p>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
