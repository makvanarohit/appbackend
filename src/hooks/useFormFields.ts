// Connects text fields to React Hook Form with very little code:
//   const field = useFormFields(form);
//   <s-text-field label="Username" {...field('username')} />
// It gives each field its value, its error message and its onInput handler.
import { useWatch } from 'react-hook-form';
import type { FieldValues, Path, PathValue, UseFormReturn } from 'react-hook-form';

type StringKeys<T extends FieldValues> = { [K in Path<T>]: PathValue<T, K> extends string ? K : never }[Path<T>];

export function useFormFields<T extends FieldValues>(form: UseFormReturn<T>) {
    const values = useWatch({ control: form.control }) as Record<string, string | undefined>;
    const { errors, isSubmitted } = form.formState;

    // "clean" can change what is typed, for example to keep only digits.
    return (name: StringKeys<T>, clean?: (text: string) => string) => ({
        value: values[name] ?? '',
        error: (errors as Record<string, { message?: string } | undefined>)[name]?.message,
        onInput: (event: { currentTarget: unknown }) => {
            const text = (event.currentTarget as { value?: string }).value ?? '';
            form.setValue(name as Path<T>, (clean ? clean(text) : text) as PathValue<T, Path<T>>, {
                shouldDirty: true,
                shouldValidate: isSubmitted,
            });
        },
    });
}