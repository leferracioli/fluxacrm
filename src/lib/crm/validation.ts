import { z } from 'zod'

const phoneSchema = z
  .string()
  .min(10, 'Informe um telefone com DDD.')
  .refine((value) => {
    const digits = value.replace(/\D/g, '')
    return digits.length === 10 || digits.length === 11
  }, 'Informe um telefone brasileiro válido com DDD.')

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do cliente.').max(120),
  phone: phoneSchema,
  email: z.union([z.literal(''), z.string().trim().email('Informe um e-mail válido.')]),
  document: z.string().trim().max(24, 'Documento muito longo.'),
  tags: z.string().max(300, 'Use até 300 caracteres para tags.'),
  source: z.string().max(60, 'Origem muito longa.'),
})

export type CustomerSchemaValues = z.infer<typeof customerSchema>

export const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres.'),
})

export const noteSchema = z.object({
  content: z.string().trim().min(1, 'Escreva uma nota antes de adicionar.').max(5000),
})
