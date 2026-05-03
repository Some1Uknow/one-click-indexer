import { NextResponse } from 'next/server'
import { createProject } from '../../../../src/lib/projects.js'

export const runtime = 'nodejs'

export async function POST(request) {
  try {
    const body = await request.json()
    const payload = await createProject(body.programId)
    return NextResponse.json(payload, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      {
        error: error.code || 'analysis_failed',
        message: error.message,
      },
      { status: error.status || 500 },
    )
  }
}
